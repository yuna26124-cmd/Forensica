type Saver = { save(file: { filename: string; data: Blob }): Promise<unknown> };
declare global { interface Window { claude?: { use(name: string): Promise<unknown> } } }

let hosted: Promise<Saver | null> | null = null;
/** Inside a claude.ai preview, ordinary downloads are blocked, so its own save function is used there. */
export function prepareDownloads() { if (window.claude?.use) hosted = window.claude.use('downloads').then(d => d as Saver | null, () => null); }

export async function saveFile(filename: string, text: string, type = 'text/csv'): Promise<void> {
  const blob = new Blob([type === 'text/csv' ? '\uFEFF' : '', text], { type: `${type};charset=utf-8` });
  if (hosted) {
    const saver = await hosted;
    if (!saver) throw new Error('Downloads aren’t available in this preview.');
    await saver.save({ filename, data: blob });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
