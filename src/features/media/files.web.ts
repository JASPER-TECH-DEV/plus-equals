import type { Exposed } from './files.types';

export async function readUri(uri: string): Promise<Uint8Array> {
  const res = await fetch(uri);
  return new Uint8Array(await res.arrayBuffer());
}

function toBlob(bytes: Uint8Array, mime = 'application/octet-stream') {
  return new Blob([bytes.slice().buffer], { type: mime });
}

export function expose(bytes: Uint8Array, _name: string, mime?: string): Exposed {
  const uri = URL.createObjectURL(toBlob(bytes, mime));
  return { uri, release: () => URL.revokeObjectURL(uri) };
}

export async function saveOrShare(bytes: Uint8Array, name: string, mime: string) {
  const { uri, release } = expose(bytes, name, mime);
  const link = document.createElement('a');
  link.href = uri;
  link.download = name;
  link.click();
  setTimeout(release, 10_000);
}
