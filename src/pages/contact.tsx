import type {ReactNode} from 'react';
import {translate} from '@docusaurus/Translate';
import Layout from '@theme/Layout';
import ContactForm from '@site/src/components/ContactForm';

export default function ContactPage(): ReactNode {
  return (
    <Layout
      title={translate({
        id: 'contactPage.title',
        message: '联系我们',
      })}
      description={translate({
        id: 'contactPage.description',
        message: '如有任何问题或合作意向，欢迎给大衍留言，我们会尽快与您联系。',
      })}>
      <main>
        <ContactForm />
      </main>
    </Layout>
  );
}
