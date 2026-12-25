import { getCollection } from 'astro:content';

/** The page of each element type, from the `element` in each page's frontmatter. */
export async function elementPages(): Promise<Record<string, string>> {
  const pages = await getCollection('docs', ({ data }) => data.element !== undefined);
  return Object.fromEntries(pages.map(({ id, data }) => [data.element, `/${id}/`]));
}
