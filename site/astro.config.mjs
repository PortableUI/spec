import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import nxGrammar from './src/nx.tmLanguage.json' with { type: 'json' };

// In the order the shapes overview shows them.
const shapes = ['rectangle', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'arc', 'sector'];

// The two engines in the trial first, then the web, then app frameworks.
const frameworks = [
  'drawnui', 'ferroui', 'svg', 'html-canvas', 'swiftui', 'flutter', 'wpf', 'avalonia', 'maui', 'uno'
];

export default defineConfig({
  site: 'https://portableui.org',
  integrations: [
    starlight({
      title: 'PortableUI Graphics',
      description: 'The PortableUI Graphics spec: what each type means, and why it is defined that way.',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/PortableUI/spec' }],
      customCss: ['./src/styles/custom.css'],
      head: [
        // The commit the build came from, which the deploy workflow looks for on the live site.
        { tag: 'meta', attrs: { name: 'portableui-build', content: process.env.GITHUB_SHA ?? 'local' } }
      ],
      editLink: { baseUrl: 'https://github.com/PortableUI/spec/edit/main/site' },
      plugins: [starlightLinksValidator()],
      expressiveCode: {
        shiki: { langs: [{ ...nxGrammar, name: 'nx' }] },
        styleOverrides: { codeFontSize: '0.72rem', borderRadius: '0.5rem' }
      },
      sidebar: [
        { label: 'Start here', items: [{ label: 'About this spec', link: '/' }, 'decisions', 'engines'] },
        { label: 'Elements', items: ['drawing', 'group', 'text-line', 'image'] },
        {
          label: 'Shapes',
          items: [{ label: 'All shapes', link: '/shapes/' }, ...shapes.map((shape) => `shapes/${shape}`)]
        },
        { label: 'Paint', items: ['paint', 'stroke', 'shadows'] },
        { label: 'Any element', items: ['common-properties', 'transforms', 'clipping', 'animation'] },
        {
          label: 'Compared with',
          items: [{ label: 'All frameworks', link: '/compare/' }, ...frameworks.map((name) => `compare/${name}`)]
        }
      ]
    })
  ]
});
