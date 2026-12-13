/**
 * The campaign tables, as the dashboard draws them.
 *
 * AOTMS's DataTable takes columns and a row per campaign, each cell already a
 * node. This is the same contract over the glass table, so a screen declares
 * its columns once and the markup never drifts from screen to screen.
 */
export function Table({ columns, rows, empty }) {
  if (!rows || rows.length === 0) {
    return <div className="gl-panel" style={{ padding: 24 }}>{empty}</div>;
  }

  return (
    <div className="gl-table-wrap">
      <table className="gl-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th className={column.className} key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, index) => (
            <tr key={index}>
              {cells.map((cell, at) => (
                <td className={columns[at]?.className} key={columns[at]?.key ?? at}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
