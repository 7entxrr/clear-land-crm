import { ChannelPartnerProvider } from '@/context/ChannelPartnerContext';

export default function ChannelPartnerPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ChannelPartnerProvider>{children}</ChannelPartnerProvider>;
}
