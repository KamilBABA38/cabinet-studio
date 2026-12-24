import { readFile } from 'node:fs/promises';
import type { Download } from '@playwright/test';

/** One slide of a presentation: its texts in order, and how many tables and pictures it has. */
export interface Slide {
  title: string;
  texts: string[];
  tables: number;
  /** The pictures that stand on the slide, by their description. Those inside a table are not here. */
  pictures: Record<string, Buffer>;
}

/** The files in a zip whose files are not compressed, as the app writes them. */
function unzip(zip: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  const end = zip.length - 22;
  if (zip.readUInt32LE(end) !== 0x06054b50) throw new Error('This is not a zip file.');
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    const size = zip.readUInt32LE(at + 24);
    const nameSize = zip.readUInt16LE(at + 28);
    const start = zip.readUInt32LE(at + 42);
    const data = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
    files.set(zip.toString('utf8', at + 46, at + 46 + nameSize), zip.subarray(data, data + size));
    at += 46 + nameSize;
  }
  return files;
}

const plain = (text: string) =>
  text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');

/** Reads a saved presentation. `xml` is everything in it that is text, to look for what must not be there. */
export async function readPresentation(
  download: Download,
): Promise<{ slides: Slide[]; xml: string }> {
  const files = unzip(await readFile(await download.path()));
  const slides: Slide[] = [];
  for (let n = 1; files.has(`ppt/slides/slide${String(n)}.xml`); n++) {
    const xml = files.get(`ppt/slides/slide${String(n)}.xml`)?.toString() ?? '';
    const links = files.get(`ppt/slides/_rels/slide${String(n)}.xml.rels`)?.toString() ?? '';
    const texts = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(([, text]) => plain(text ?? ''));
    const [title = ''] = /<p:ph type="(?:ctrT|t)itle"\/>.*?<\/p:sp>/.exec(xml) ?? [];
    const pictures: Record<string, Buffer> = {};
    for (const [, description, id] of xml.matchAll(
      /<p:pic>.*?descr="([^"]*)".*?r:embed="(\w+)".*?<\/p:pic>/g,
    )) {
      const target = new RegExp(`Id="${id ?? ''}"[^>]*Target="\\.\\./([^"]+)"`).exec(links)?.[1];
      const picture = files.get(`ppt/${target ?? ''}`);
      if (!picture) throw new Error(`Slide ${String(n)} has a picture that is not in the file.`);
      pictures[plain(description ?? '')] = picture;
    }
    slides.push({
      title: plain(/<a:t>([^<]*)/.exec(title)?.[1] ?? ''),
      texts,
      tables: xml.split('<a:tbl>').length - 1,
      pictures,
    });
  }
  const xml = [...files]
    .filter(([name]) => /xml|rels/.test(name))
    .map(([, data]) => data.toString())
    .join('\n');
  return { slides, xml };
}
