import type { ReactNode } from 'react';

const SUPPORT_URL = 'https://t.me/muddatosupport';

/** Render plain text with `@MuddatoSupport` mentions turned into links to the
 *  support Telegram (#63). Surrounding text is preserved verbatim. */
export function linkifySupport(text: string): ReactNode {
  return text.split(/(@MuddatoSupport)/g).map((part, i) =>
    part === '@MuddatoSupport' ? (
      <a
        key={i}
        href={SUPPORT_URL}
        target="_blank"
        rel="noreferrer"
        className="text-accent underline underline-offset-2"
      >
        @MuddatoSupport
      </a>
    ) : (
      part
    ),
  );
}
