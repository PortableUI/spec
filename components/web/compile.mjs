// Compiles an NX file that uses the components, with everything it imports, into the images that a browser runs.
import { host, nxFiles } from '../../scripts/nx.mjs';

const folders = ['foundation/nx', 'graphics/nx', 'layout/nx', 'behavior/nx', 'components/nx', 'components/nx/themes'];

/** The compiled modules, by name. `entry` is a path from the top of the repository, such as "components/examples/demo.nx". */
export function compile(entry) {
  const modules = [...folders, entry.slice(0, entry.lastIndexOf('/'))].flatMap(nxFiles);
  const artifact = host.buildWorkspaceArtifact({ modules, entry });
  try {
    return Object.fromEntries(artifact.generateNxIr({ modules: [] }).map(({ bytes, metadata }) => [metadata.identity, bytes]));
  } finally {
    artifact.dispose();
  }
}
