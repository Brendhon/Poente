import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export interface FormValidationIssue {
  id: string;
  message: string;
}

interface FormValidationSummaryProps {
  attempt: number;
  issues: FormValidationIssue[];
  onRevealIssue?: (id: string) => void;
}

export function FormValidationSummary({
  attempt,
  issues,
  onRevealIssue,
}: FormValidationSummaryProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const summaryRef = useRef<HTMLElement>(null);
  const focusedAttempt = useRef(0);
  const [target, setTarget] = useState<{ id: string } | null>(null);

  useEffect(() => {
    if (target) document.getElementById(target.id)?.focus();
  }, [target]);

  useEffect(() => {
    if (!issues.length || attempt === focusedAttempt.current) return;

    focusedAttempt.current = attempt;
    if (issues.length === 1) {
      document.getElementById(issues[0].id)?.focus();
    } else {
      summaryRef.current?.focus();
    }
  }, [attempt, issues]);

  if (!attempt || issues.length < 2) return null;

  return (
    <section
      ref={summaryRef}
      aria-labelledby={titleId}
      tabIndex={-1}
      className="space-y-2 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger focus:outline-2 focus:outline-offset-2"
    >
      <h2 id={titleId} className="font-semibold">
        {t('form.review')}
      </h2>
      <ul className="list-disc space-y-1 pl-4">
        {issues.map(({ id, message }) => (
          <li key={id}>
            <a
              className="underline underline-offset-2"
              href={`#${id}`}
              onClick={(event) => {
                event.preventDefault();
                onRevealIssue?.(id);
                setTarget({ id });
              }}
            >
              {message}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
