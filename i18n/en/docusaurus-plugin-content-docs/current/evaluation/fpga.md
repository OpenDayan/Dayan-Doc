---
sidebar_position: 2
---

# FPGA 演示平台（AXVU13P）

本工程是一个面向 RISC-V NPU 加速器（DUT, Device Under Test）的 FPGA 验证平台，运行于 AXVU13P 板卡（器件 `xcvu13p-fhgb2104-2-i`），使用 Vivado 2024.2 开发。

平台核心目标：主机通过 PCIe 访问并控制 DUT，DUT 通过 AXI 读写板载 DDR4 内存，构成完整的「Host ⇄ FPGA ⇄ DRAM」验证链路。

![fpga](../architecture/img/fpga.png)

## 目录结构

| 目录 / 文件 | 作用 |
| --- | --- |
| `src/rtl/` | chisel 生成的 DUT RTL，顶层默认为 `RvtsocWrapper.v` |
| `src/bd/soc_bd.tcl` | 块设计（BD）重建脚本，平台的硬件骨架 |
| `src/xdc/` | 引脚与时序约束：`pcie.xdc`、`ddr4.xdc`、`soc.xdc` |
| `tcl/` | 工程生成 / 综合 / 实现 TCL 脚本 |
| `tcl/configs/` | DUT 配置预设：`cluster.tcl`、`rvtsoc.tcl` |
| `scripts/update_rtl.sh` | 从远端 / 本地同步 Chipyard 生成代码到 `src/rtl/` |
| `makefile` | 顶层构建入口（config → gen-prj → syn → impl） |

## 硬件架构（Block Design）

顶层模块为 `soc_wrapper`（由 `soc.bd` 自动生成的 wrapper）。块设计内含两个层级单元（hierarchical cell）和若干 Xilinx IP。

### DUT（待测设计）

由 Chipyard + CIRCT firtool 生成，当前默认顶层为 **`RvtsocWrapper`**（可替换为 `ClusterWrapper`）。

| 接口 | 方向 | 位宽 | 作用 |
| --- | --- | --- | --- |
| `s_axi` | Slave | 64-bit 数据 / 40-bit 地址 / 7-bit ID | 主机 MMIO 控制寄存器通路 |
| `m_axi` | Master | 40-bit 地址 / 12-bit ID | DUT 访问 DDR4 内存 |
| `clock` / `reset` | 输入 | — | 工作时钟与复位 |
| `int_usr_irq_req` / `int_usr_irq_ack` | 输出/输入 | 1-bit | 向主机发起中断 |

### xdma 层级（主机通路）

- **XDMA IP**（`xdma:4.1`）：PCIe Gen3 ×16（`8.0 GT/s`，100 MHz 参考时钟），M_AXI 主口。
- **`util_ds_buf_0`**（IBUFDSGTE）：PCIe 差分参考时钟缓冲。
- 对外引出：差分参考时钟输入 `CLK_IN_D_0`、PCIe 物理 lane `pcie_mgt_0`、复位 `PCIe_rst_n`。
- 输出：`axi_aclk`、`axi_aresetn`、`usr_irq_req/ack`（DUT 向主机发 MSI 中断）。

### ddr4 层级（板载内存）

- **DDR4 MIG**（`ddr4:2.2`）：SODIMM `MTA16ATF2G64HZ-2G3`，200 MHz 输入时钟（`InputClockPeriod=5000` ps），数据周期 1 ns（`TimePeriod=1000`），`AxiIDWidth=16`。
- **`proc_sys_reset_0`**：复位同步。
- **`util_vector_logic_0`**（NOT 门）：复位极性转换（`axi_aresetn` → DDR `sys_rst` 高有效）。

### 互连（SmartConnect）

**`smartconnect_1`**（2 个 Master 口、2 时钟域）：

| 端口 | 连接 |
| --- | --- |
| S00 | XDMA `M_AXI` |
| M00 | → `smartconnect_0`（DMA → DDR4 通路） |
| M01 | → DUT `s_axi`（MMIO 通路） |

**`smartconnect_0`**（主口数 = `dut_axi_m_num + 1`，3 时钟域，Slave 数随 DUT Master 数动态扩展）：

| 端口 | 连接 |
| --- | --- |
| M00 | → DDR4 `C0_DDR4_S_AXI` |
| S00 | ← `smartconnect_1` |
| S01 | ← DUT Master 口（`m_axi`） |

### 时钟与复位

- **`clk_wiz_0`**（MMCM）：以 DDR4 `ui_clk` 为输入，输出 `clk_out1`（默认 50 MHz）作为 DUT 工作时钟；可用 `set_clk.tcl` 修改。
- **`proc_sys_reset_0`**（顶层）：复位同步，跨 PCIe / DDR / DUT 三个时钟域。
- 三个时钟域：`xdma axi_aclk`（PCIe 域）、`ddr4 ui_clk`（DDR 域）、`clk_wiz clk_out1`（DUT 域），由两个 SmartConnect 跨域桥接。

## 地址映射

来自 `tcl/add_dut.tcl` 与 `tcl/configs/*.tcl`：

| 区域 | 基址 | 范围 | 说明 |
| --- | --- | --- | --- |
| DDR4 | `0x0000_0000_0000_0000` | 16 GB | 主机 DMA 与 DUT Master 共享 |
| DUT 控制寄存器（`s_axi`） | `0x0000_0040_0000_0000` | 2 GB | 主机经 XDMA 访问的 MMIO 空间 |
| DUT Master AXI → | 映射到 DDR4 地址段 | — | DUT 视角的 DDR4 窗口 |

## DUT 配置预设

`tcl/configs/` 提供可切换的 DUT 配置，通过 `make config CONFIG=<name>` 选择（写入 `tcl/config.tcl`）：

| 配置文件 | 顶层模块 | Master AXI 口 |
| --- | --- | --- |
| `rvtsoc.tcl`（当前默认） | `RvtsocWrapper` | `m_axi` |
| `cluster.tcl` | `ClusterWrapper` | `m_axi_0`, `m_axi_1` |

`common.tcl` 读取 `dut_axi_m_names` 后，由 `add_dut.tcl` 动态设置 `smartconnect_0` 的 Slave 数量并完成连线，支持任意数量的 DUT AXI Master。

## 引脚约束（`src/xdc/`）

- **`pcie.xdc`**：PCIe Gen3 ×16 的 16 对收发 lane 引脚、100 MHz 差分参考时钟（10 ns 周期）、`PCIe_rst_n`（上拉、LVCMOS18）。
- **`ddr4.xdc`**：DDR4 SODIMM 的 DQ / DQS / 地址等引脚、200 MHz 差分时钟（5 ns，`DIFF_SSTL12`）。
- **`soc.xdc`**：bitstream 烧录配置——SPI ×8 Flash、85 MHz（用于 Flash 启动加载）。

## 构建流程

### 同步 DUT RTL

```bash
./scripts/update_rtl.sh <SRC_PATH> <TOP_NAME>
# 例如：
./scripts/update_rtl.sh vef:npu-work/.../RvtsocWrapper/ RvtsocWrapper
```

`update_rtl.sh` 用 `rsync` 把 Chipyard 生成代码同步到 `src/rtl/`，并把顶层 `<TOP_NAME>.sv` 重命名为 `<TOP_NAME>.v`。

### Makefile 目标

```bash
make config CONFIG=rvtsoc    # 选择 DUT 配置 → tcl/config.tcl
make gen-prj                 # gen_prj.tcl：建工程 → 加 RTL → 重建 BD → add_dut → wrapper → 校验
make syn                     # syn.tcl：综合
make impl                    # impl.tcl：实现 + write_bitstream + 时序/资源报告
```

- 综合实现的并行度按主机 CPU 核数自动计算，`maxThreads=8`。
- 综合结果拷贝到 `out/syn/`，实现结果（含 bitstream、报告）拷贝到 `out/impl/`。

### 工具脚本

| 脚本 | 作用 |
| --- | --- |
| `tcl/set_clk.tcl <MHz>` | 运行时修改 DUT 输入时钟频率（修改 `clk_wiz_0` 的 `CLKOUT1`） |
| `tcl/gen_prj.tcl` | 生成整个 Vivado 工程 |
| `tcl/syn.tcl` / `tcl/impl.tcl` | 综合 / 实现 |
| `tcl/write_soc_bd_tcl.tcl` | 从已有 BD 导出 `soc_bd.tcl` |

## 关键设计特点

1. **DUT 与平台解耦**：DUT 作为外部模块由 `add_dut.tcl` 动态接入；`soc_bd.tcl` 只含「主机侧 + 内存侧」固定骨架。更换 DUT 只需改配置文件，无需重建整个 BD。
2. **多 Master 支持**：`smartconnect_0` 的 Slave 数随 DUT Master 数动态扩展（`NUM_SI = dut_axi_m_num + 1`）。
3. **完整 Host 验证链路**：PCIe DMA（大块数据搬移）+ MMIO（寄存器控制）+ MSI 中断 + DDR4 共享内存。
4. **完全脚本化重建**：整个工程不依赖二进制 `.xpr` / `.bd`，靠纯 TCL + RTL 即可重建，便于版本管理与 CI 集成。
