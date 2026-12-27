import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import { nxPrograms } from '../components/web/programs.mjs';
import nxGrammar from './src/nx.tmLanguage.json' with { type: 'json' };

/** A type that isn't used by itself, but that others inherit from. */
const base = (slug) => ({ slug, badge: { text: 'Base', class: 'base-badge' } });

// In the order the shapes overview shows them.
const shapes = ['rectangle', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'arc', 'sector'];

// The comparison pages by family. The overview lists the frameworks in the same order.
const families = {
  'First engines': ['drawnui', 'ferroui'],
  Web: ['svg', 'css', 'html-canvas'],
  Mobile: ['swiftui', 'flutter'],
  XAML: ['wpf', 'avalonia', 'maui', 'uno']
};

export default defineConfig({
  site: 'https://portableui.org',
  // Pages that have moved.
  redirects: {
    '/graphics/drawing': '/graphics/canvas/',
    '/layout/layout-element': '/foundation/layout-element/',
    '/layout/containers/container': '/foundation/container/'
  },
  vite: { plugins: [nxPrograms()] },
  integrations: [
    starlight({
      title: 'PortableUI',
      description: 'The PortableUI spec: what each type means, and why it is defined that way.',
      // The draft's branch until it is merged, because main doesn't have the spec yet. Links in the pages do the same.
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/PortableUI/spec/tree/claude/project-thread-ufx5r6' }
      ],
      components: { PageTitle: './src/components/PageTitle.astro' },
      customCss: ['./src/styles/custom.css'],
      head: [
        // The commit the build came from, which the deploy workflow looks for on the live site.
        { tag: 'meta', attrs: { name: 'portableui-build', content: process.env.GITHUB_SHA ?? 'local' } }
      ],
      plugins: [starlightLinksValidator()],
      expressiveCode: {
        shiki: { langs: [{ ...nxGrammar, name: 'nx' }] },
        styleOverrides: { codeFontSize: '0.72rem', borderRadius: '0.5rem' }
      },
      sidebar: [
        { label: 'Start here', items: [{ label: 'About PortableUI', link: '/' }, 'parts', 'hierarchy', 'decisions', 'engines'] },
        {
          label: 'Foundation',
          items: [
            base('foundation/ui-element'),
            base('foundation/layout-element'),
            base('foundation/container'),
            ...['units', 'paint', 'shadows', 'fonts', 'transforms', 'animation'].map((page) => `foundation/${page}`)
          ]
        },
        {
          label: 'Graphics',
          items: [
            { label: 'Overview', link: '/graphics/' },
            base('graphics/graphics-element'),
            'graphics/canvas',
            'graphics/group',
            {
              label: 'Shapes',
              collapsed: true,
              items: [
                { label: 'All shapes', link: '/graphics/shapes/' },
                base('graphics/shapes/shape'),
                base('graphics/shapes/filled-shape'),
                ...shapes.map((shape) => `graphics/shapes/${shape}`)
              ]
            },
            ...['stroke', 'text-line', 'image', 'clipping'].map((page) => `graphics/${page}`)
          ]
        },
        {
          label: 'Layout',
          items: [
            { label: 'Overview', link: '/layout/' },
            {
              label: 'Containers',
              items: [
                { label: 'All containers', link: '/layout/containers/' },
                ...['row', 'column', 'box', 'z-stack', 'grid', 'grid-row'].map((container) => `layout/containers/${container}`),
                'graphics/canvas'
              ]
            },
            ...['text', 'scroll-view', 'size', 'placing', 'look', 'sizing-rules', 'shared-code'].map(
              (page) => `layout/${page}`
            )
          ]
        },
        {
          label: 'Behavior',
          items: [
            { label: 'Overview', link: '/behavior/' },
            ...['press-area', 'drag-area', 'text-input', 'focus-group', 'popup'].map((page) => `behavior/${page}`)
          ]
        },
        {
          label: 'Components',
          items: ['components/brand-color']
        },
        {
          label: 'Compared with',
          items: [
            { label: 'All frameworks', link: '/compare/' },
            ...Object.entries(families).map(([label, names]) => ({
              label,
              items: names.map((name) => `compare/${name}`)
            }))
          ]
        }
      ]
    })
  ]
});
