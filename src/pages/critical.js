import React from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import ssr from '../utils/ssr';

const CriticalPage = () => {
  const router = useRouter();
  const { data } = router.query;

  return (
    <div>
      <Head>
        <title>Página Crítica con SSR</title>
        <meta name="description" content="Página con SSR implementado" />
      </Head>
      <h1>Página Crítica con SSR</h1>
      <p>Contenido dinámico: {data?.content}</p>
    </div>
  );
};

export const getServerSideProps = async () => {
  // const data = await ssr.fetchData();
  const data = getExchangeRates();
  return {
    props: {
      data,
    },
  };
};

export default CriticalPage;
