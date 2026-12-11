import React from 'react';
import Head from 'next/head';
import Link from 'next/link';

const LabLayout = ({ title, description, children }) => (
  <>
    <Head>
      <title>{`${title} · Laboratorio de renderizado`}</title>
      <meta name="description" content={description} />
    </Head>
    <main className="container">
      <nav aria-label="Variantes del laboratorio" className="lab-nav">
        <Link href="/lab">Inicio</Link>
        <Link href="/lab/csr">CSR</Link>
        <Link href="/lab/ssr">SSR</Link>
        <Link href="/lab/ssg">SSG</Link>
        <Link href="/lab/isr">ISR</Link>
      </nav>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </main>
  </>
);

export default LabLayout;
