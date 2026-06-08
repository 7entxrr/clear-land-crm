import { ChannelPartnerProvider } from '@/context/ChannelPartnerContext';

export default function ChannelPartnerLoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ChannelPartnerProvider>{children}</ChannelPartnerProvider>;
}
