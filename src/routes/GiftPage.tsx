interface GiftPageProps {
  /** Encoded bouquet from the share link (decoded in stage 5). */
  data: string;
}

// Gift mode (stage 5): full-screen spinning bouquet decoded from the link.
export function GiftPage({ data }: GiftPageProps) {
  return <main className="fixed inset-0 bg-stage-outer" data-bouquet-length={data.length} />;
}
