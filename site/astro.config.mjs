import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import nxGrammar from './src/nx.tmLanguage.json' with { type: 'json' };

export default defineConfig({
  integrations: [
    starlight({
      title: 'PortableUI Graphics',
      description: 'The PortableUI Graphics spec: what each type means, and why it is defined that way.',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/PortableUI/spec' }],
      customCss: ['./src/styles/custom.css'],
      editLink: { baseUrl: 'https://github.com/PortableUI/spec/edit/main/site' },
      plugins: [starlightLinksValidator()],
      expressiveCode: {
        shiki: { langs: [{ ...nxGrammar, name: 'nx' }] },
        styleOverrides: { codeFontSize: '0.72rem', borderRadius: '0.5rem' }
      },
      sidebar: [
        { label: 'Start here', items: [{ label: 'About this spec', link: '/' }, 'svg', 'decisions', 'engines'] },
        {
          label: 'The definition',
          items: [
            'drawing',
            { label: 'Shapes', link: '/shapes/' },
            { label: 'Arc in detail', link: '/shapes/arc/' },
            'paint',
            'text-and-images',
            'animation'
          ]
        }
      ]
    })
  ]
});
