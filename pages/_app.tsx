import type { AppProps } from 'next/app';
import '@/app/globals.css';
import '@aimee.shop/blocks/styles.css';

export default function App({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
