import type {FormEvent, ReactNode} from 'react';
import {useEffect, useRef, useState} from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {translate} from '@docusaurus/Translate';
import Heading from '@theme/Heading';

import styles from './styles.module.css';

type SubmitStatus =
  | {type: 'idle'; message: ''}
  | {type: 'submitting'; message: string}
  | {type: 'success'; message: string}
  | {type: 'error'; message: string};

type ApiResponse = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string>;
};

type FieldName =
  | 'name'
  | 'email'
  | 'phone'
  | 'company'
  | 'message'
  | 'turnstile';

type FieldErrors = Partial<Record<FieldName, string>>;

type TurnstileOptions = {
  sitekey: string;
  theme: 'auto';
  size: 'flexible';
  language: string;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
};

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const initialStatus: SubmitStatus = {type: 'idle', message: ''};
const fieldOrder: FieldName[] = [
  'name',
  'email',
  'phone',
  'company',
  'message',
  'turnstile',
];

const fieldLabels: Record<FieldName, {id: string; message: string}> = {
  name: {id: 'contactForm.field.name', message: '姓名'},
  email: {id: 'contactForm.field.email', message: '电子邮箱'},
  phone: {id: 'contactForm.field.phone', message: '联系电话'},
  company: {id: 'contactForm.field.company', message: '工作单位'},
  message: {id: 'contactForm.field.message', message: '留言信息'},
  turnstile: {id: 'contactForm.field.turnstile', message: '人机验证'},
};

let turnstileLoader: Promise<TurnstileApi> | undefined;

function isValidTurnstileSiteKey(value: string): boolean {
  // Production keys start with 0x; Cloudflare testing keys start with 1x-3x.
  return /^(?:0x|[123]x)[A-Za-z0-9_-]{18,}$/.test(value);
}

function isFieldName(value: string): value is FieldName {
  return fieldOrder.includes(value as FieldName);
}

function normalizeFieldErrors(errors?: Record<string, string>): FieldErrors {
  if (!errors) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(errors).filter(
      (entry): entry is [FieldName, string] =>
        isFieldName(entry[0]) && typeof entry[1] === 'string',
    ),
  );
}

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }

  if (!turnstileLoader) {
    turnstileLoader = new Promise((resolve, reject) => {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[data-turnstile-script]',
      );
      const script = existingScript ?? document.createElement('script');

      const handleLoad = () => {
        if (window.turnstile) {
          resolve(window.turnstile);
        } else {
          reject(new Error('Turnstile API did not initialize.'));
        }
      };

      const handleError = () => {
        turnstileLoader = undefined;
        reject(new Error('Unable to load Turnstile.'));
      };

      script.addEventListener('load', handleLoad, {once: true});
      script.addEventListener('error', handleError, {once: true});

      if (!existingScript) {
        script.src =
          'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.dataset.turnstileScript = 'true';
        document.head.appendChild(script);
      }
    });
  }

  return turnstileLoader;
}

export default function ContactForm(): ReactNode {
  const {siteConfig, locale} = useDocusaurusContext();
  const turnstileSiteKey = String(
    siteConfig.customFields?.turnstileSiteKey ?? '',
  );
  const hasValidTurnstileSiteKey = isValidTurnstileSiteKey(turnstileSiteKey);
  const [status, setStatus] = useState<SubmitStatus>(initialStatus);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileError, setTurnstileError] = useState('');
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!hasValidTurnstileSiteKey || !turnstileContainerRef.current) {
      return;
    }

    let cancelled = false;

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !turnstileContainerRef.current) {
          return;
        }

        turnstileWidgetIdRef.current = turnstile.render(
          turnstileContainerRef.current,
          {
            sitekey: turnstileSiteKey,
            theme: 'auto',
            size: 'flexible',
            language: locale === 'en' ? 'en' : 'zh-cn',
            callback: (token) => {
              setTurnstileToken(token);
              setTurnstileError('');
              setFieldErrors((current) => {
                if (!current.turnstile) {
                  return current;
                }
                const next = {...current};
                delete next.turnstile;
                return next;
              });
            },
            'expired-callback': () => {
              setTurnstileToken('');
              setTurnstileError(
                translate({
                  id: 'contactForm.turnstile.expired',
                  message: '验证已过期，请重新完成人机验证。',
                }),
              );
            },
            'error-callback': () => {
              setTurnstileToken('');
              setTurnstileError(
                translate({
                  id: 'contactForm.turnstile.loadFailed',
                  message: '人机验证加载失败，请刷新页面重试。',
                }),
              );
            },
          },
        );
      })
      .catch(() => {
        if (!cancelled) {
          setTurnstileError(
            translate({
              id: 'contactForm.turnstile.loadFailed',
              message: '人机验证加载失败，请刷新页面重试。',
            }),
          );
        }
      });

    return () => {
      cancelled = true;
      if (window.turnstile && turnstileWidgetIdRef.current) {
        window.turnstile.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = undefined;
      }
    };
  }, [hasValidTurnstileSiteKey, turnstileSiteKey, locale]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (status.type === 'submitting') {
      return;
    }

    if (!turnstileToken) {
      setStatus({
        type: 'error',
        message: translate({
          id: 'contactForm.status.turnstileRequired',
          message: '请先完成人机验证。',
        }),
      });
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);

    setFieldErrors({});
    setStatus({
      type: 'submitting',
      message: translate({
        id: 'contactForm.status.submitting',
        message: '正在提交，请稍候…',
      }),
    });

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          ...Object.fromEntries(formData.entries()),
          'cf-turnstile-response': turnstileToken,
        }),
      });

      const result = (await response.json().catch(() => ({}))) as ApiResponse;

      if (!response.ok) {
        const nextErrors = normalizeFieldErrors(result.errors);
        const invalidFields = fieldOrder.filter((field) => nextErrors[field]);
        setFieldErrors(nextErrors);

        if (invalidFields.length > 0) {
          const firstInvalidField = invalidFields[0];
          if (firstInvalidField !== 'turnstile') {
            const firstInvalidElement = form.elements.namedItem(
              firstInvalidField,
            );
            if (firstInvalidElement instanceof HTMLElement) {
              firstInvalidElement.focus();
            }
          }

          throw new Error(
            `${translate({id: 'contactForm.status.checkFields', message: '请检查：'})}${invalidFields
              .map((field) => translate(fieldLabels[field]))
              .join('、')}。`,
          );
        }

        throw new Error(
          result.message ||
            translate({
              id: 'contactForm.status.submitFailed',
              message: '提交失败，请稍后重试。',
            }),
        );
      }

      form.reset();
      setFieldErrors({});
      setStatus({
        type: 'success',
        message:
          result.message ||
          translate({
            id: 'contactForm.status.success',
            message: '留言已收到，我们会尽快与您联系。',
          }),
      });
    } catch (error) {
      setStatus({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : translate({
                id: 'contactForm.status.submitFailed',
                message: '提交失败，请稍后重试。',
              }),
      });
    } finally {
      setTurnstileToken('');
      if (window.turnstile && turnstileWidgetIdRef.current) {
        window.turnstile.reset(turnstileWidgetIdRef.current);
      }
    }
  }

  function handleFormChange(event: FormEvent<HTMLFormElement>) {
    const target = event.target;
    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement)
    ) {
      return;
    }

    const fieldName = target.name;
    if (!isFieldName(fieldName)) {
      return;
    }

    if (status.type === 'error') {
      setStatus(initialStatus);
    }

    setFieldErrors((current) => {
      if (!current[fieldName]) {
        return current;
      }
      const next = {...current};
      delete next[fieldName];
      return next;
    });
  }

  return (
    <section className={styles.contactSection}>
      <div className={`container ${styles.contactLayout}`}>
        <div className={styles.introduction}>
          <span className={styles.eyebrow}>
            {translate({id: 'contactForm.eyebrow', message: '联系我们'})}
          </span>
          <Heading as="h2" className={styles.title} id="contact">
            {translate({
              id: 'contactForm.title',
              message: '有任何问题，欢迎给我们留言',
            })}
          </Heading>
          <p className={styles.description}>
            {translate({
              id: 'contactForm.description',
              message:
                '请填写右侧表单并简要描述您的需求。我们收到后会通过电子邮箱或电话与您联系。',
            })}
          </p>
          <div className={styles.responseNote}>
            <span className={styles.responseIcon} aria-hidden="true">
              ✓
            </span>
            <span>
              {translate({
                id: 'contactForm.privacyNote',
                message: '您的信息仅用于本次沟通，我们会妥善保管。',
              })}
            </span>
          </div>
        </div>

        <form
          className={styles.formCard}
          onSubmit={handleSubmit}
          onChange={handleFormChange}>
          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label htmlFor="contact-name">
                {translate(fieldLabels.name)}{' '}
                <span className={styles.required}>*</span>
              </label>
              <input
                id="contact-name"
                name="name"
                type="text"
                autoComplete="name"
                maxLength={80}
                placeholder={translate({
                  id: 'contactForm.placeholder.name',
                  message: '请输入您的姓名',
                })}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={
                  fieldErrors.name ? 'contact-name-error' : undefined
                }
                required
              />
              {fieldErrors.name ? (
                <span
                  className={styles.fieldError}
                  id="contact-name-error"
                  role="alert">
                  {fieldErrors.name}
                </span>
              ) : null}
            </div>

            <div className={styles.field}>
              <label htmlFor="contact-email">
                {translate(fieldLabels.email)}{' '}
                <span className={styles.required}>*</span>
              </label>
              <input
                id="contact-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={254}
                placeholder="name@example.com"
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={
                  fieldErrors.email ? 'contact-email-error' : undefined
                }
                required
              />
              {fieldErrors.email ? (
                <span
                  className={styles.fieldError}
                  id="contact-email-error"
                  role="alert">
                  {fieldErrors.email}
                </span>
              ) : null}
            </div>

            <div className={styles.field}>
              <label htmlFor="contact-phone">
                {translate(fieldLabels.phone)}
              </label>
              <input
                id="contact-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={30}
                placeholder={translate({
                  id: 'contactForm.placeholder.phone',
                  message: '请输入联系电话',
                })}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={
                  fieldErrors.phone ? 'contact-phone-error' : undefined
                }
              />
              {fieldErrors.phone ? (
                <span
                  className={styles.fieldError}
                  id="contact-phone-error"
                  role="alert">
                  {fieldErrors.phone}
                </span>
              ) : null}
            </div>

            <div className={styles.field}>
              <label htmlFor="contact-company">
                {translate(fieldLabels.company)}
              </label>
              <input
                id="contact-company"
                name="company"
                type="text"
                autoComplete="organization"
                maxLength={120}
                placeholder={translate({
                  id: 'contactForm.placeholder.company',
                  message: '请输入工作单位',
                })}
                aria-invalid={Boolean(fieldErrors.company)}
                aria-describedby={
                  fieldErrors.company ? 'contact-company-error' : undefined
                }
              />
              {fieldErrors.company ? (
                <span
                  className={styles.fieldError}
                  id="contact-company-error"
                  role="alert">
                  {fieldErrors.company}
                </span>
              ) : null}
            </div>

            <div className={`${styles.field} ${styles.fullWidth}`}>
              <label htmlFor="contact-message">
                {translate(fieldLabels.message)}{' '}
                <span className={styles.required}>*</span>
              </label>
              <textarea
                id="contact-message"
                name="message"
                rows={6}
                maxLength={3000}
                placeholder={translate({
                  id: 'contactForm.placeholder.message',
                  message: '请简要描述您的问题或需求',
                })}
                aria-invalid={Boolean(fieldErrors.message)}
                aria-describedby={
                  fieldErrors.message
                    ? 'contact-message-hint contact-message-error'
                    : 'contact-message-hint'
                }
                required
              />
              {fieldErrors.message ? (
                <span
                  className={styles.fieldError}
                  id="contact-message-error"
                  role="alert">
                  {fieldErrors.message}
                </span>
              ) : null}
              <span className={styles.hint} id="contact-message-hint">
                {translate({
                  id: 'contactForm.messageHint',
                  message: '最多 3000 个字符',
                })}
              </span>
            </div>
          </div>

          <div className={styles.honeypot} aria-hidden="true">
            <label htmlFor="contact-website">
              {translate({id: 'contactForm.field.website', message: '网站'})}
            </label>
            <input
              id="contact-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>

          <div className={styles.turnstileArea}>
            <div className={styles.turnstileHeader}>
              <span className={styles.turnstileTitle}>
                {translate({
                  id: 'contactForm.turnstile.title',
                  message: '安全验证',
                })}{' '}
                <span className={styles.required}>*</span>
              </span>
              <span
                className={`${styles.turnstileDescription} ${
                  turnstileToken ? styles.turnstileVerified : ''
                }`}
                role="status"
                aria-live="polite">
                {turnstileToken
                  ? translate({
                      id: 'contactForm.turnstile.verified',
                      message: '验证已通过，可以提交留言。',
                    })
                  : translate({
                      id: 'contactForm.turnstile.description',
                      message: '请完成人机验证，验证成功后即可提交留言。',
                    })}
              </span>
            </div>
            {hasValidTurnstileSiteKey ? (
              <div ref={turnstileContainerRef} className={styles.turnstile} />
            ) : (
              <div className={styles.turnstileConfigError} role="alert">
                {turnstileSiteKey
                  ? translate({
                      id: 'contactForm.turnstile.invalidKey',
                      message: '人机验证 Site Key 配置无效，请联系网站管理员。',
                    })
                  : translate({
                      id: 'contactForm.turnstile.notConfigured',
                      message: '人机验证尚未配置，请联系网站管理员。',
                    })}
              </div>
            )}
            {turnstileError || fieldErrors.turnstile ? (
              <div className={styles.turnstileError} role="alert">
                {turnstileError || fieldErrors.turnstile}
              </div>
            ) : null}
          </div>

          <div className={styles.formFooter}>
            <button
              className={`button button--primary button--lg ${styles.submitButton}`}
              type="submit"
              disabled={
                status.type === 'submitting' ||
                !hasValidTurnstileSiteKey ||
                !turnstileToken
              }>
              {status.type === 'submitting'
                ? translate({
                    id: 'contactForm.submitting',
                    message: '提交中…',
                  })
                : translate({
                    id: 'contactForm.submit',
                    message: '提交留言',
                  })}
            </button>

            <div
              className={`${styles.status} ${
                status.type === 'success'
                  ? styles.success
                  : status.type === 'error'
                    ? styles.error
                    : ''
              }`}
              role={status.type === 'error' ? 'alert' : 'status'}
              aria-live="polite">
              {status.message}
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
