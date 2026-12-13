// One example per variable. Meta refuses a template whose variables have no
// sample, so this is part of the message rather than a preview extra — which
// is why it sits between the content and the buttons, in submission order.
export function ExampleFields({ tokens, examples, format, onChange }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {tokens.map((token, index) => {
        const id = `template-example-${index}`;
        const value = examples[token] ?? '';

        return (
          // The label and its field share a row when there is room and stack
          // when there is not; a fixed label column keeps the samples aligned.
          <div
            key={token}
            style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}
          >
            <label
              className="gl-mono"
              htmlFor={id}
              style={{ flex: '0 0 140px', fontSize: 13, fontWeight: 600, color: 'var(--gl-ink)' }}
            >
              {`{{${token}}}`}
            </label>
            <input
              autoComplete="off"
              className="gl-input"
              id={id}
              onChange={(event) => onChange(token, event.target.value)}
              placeholder={format === 'POSITIONAL' ? 'What a customer would see' : 'e.g. Amina'}
              spellCheck={false}
              style={{ flex: '1 1 200px', height: 40, fontSize: 13.5 }}
              type="text"
              value={value}
            />
          </div>
        );
      })}
    </div>
  );
}
