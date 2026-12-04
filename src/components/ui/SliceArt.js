/** Decoration for page headers: a cut citrus slice in pista and a guava drop. Purely visual. */
export default function SliceArt({ className = '' }) {
  return (
    <svg viewBox="0 0 220 140" aria-hidden="true" focusable="false" className={className}>
      <g transform="translate(142 62)">
        <circle r="74" fill="var(--color-sand)" />
        <circle r="63" fill="#fff" opacity=".85" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <path key={a} d="M0 -7L19 -51Q0 -61 -19 -51Z" fill="var(--color-sand)" transform={`rotate(${a})`} />
        ))}
        <circle r="6" fill="var(--color-sand)" />
      </g>
      <circle cx="62" cy="104" r="27" fill="var(--color-rose)" />
      <circle cx="53" cy="95" r="7" fill="#fff" opacity=".6" />
      <circle cx="36" cy="52" r="11" fill="var(--color-falsa)" opacity=".55" />
      <circle cx="205" cy="128" r="9" fill="var(--color-falsa)" opacity=".35" />
    </svg>
  );
}
