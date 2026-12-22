import { useId, type ReactNode } from 'react';
import { CaptionField } from './CaptionField';
import { KeepSection } from './KeepSection';
import { LanguageList } from './LanguageList';
import { SearchBox } from './SearchBox';
import { ShareSection } from './ShareSection';
import { ShapeControls } from './ShapeControls';
import { UploadButton } from './UploadButton';
import { ui } from './ui';

interface ControlsPanelProps {
  onFile: (file: File) => void;
  uploadError: string | null;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={ui.section} aria-labelledby={id}>
      <h2 id={id} className={ui.heading}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function ControlsPanel({ onFile, uploadError }: ControlsPanelProps) {
  return (
    <div className="space-y-5">
      <Section title="Photo and caption">
        <div className="space-y-4">
          <UploadButton onFile={onFile} error={uploadError} />
          <CaptionField />
        </div>
      </Section>
      <Section title="Share">
        <ShareSection />
      </Section>
      <Section title="Print and keep">
        <KeepSection />
      </Section>
      <Section title="Shape">
        <ShapeControls />
      </Section>
      <Section title="Count by language">
        <LanguageList />
      </Section>
      <Section title="Search">
        <SearchBox />
      </Section>
    </div>
  );
}
