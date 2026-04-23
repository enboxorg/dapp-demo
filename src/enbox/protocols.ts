import {
  ConnectProtocol,
  ListsProtocol,
  ProfileProtocol,
  SocialGraphProtocol,
} from '@enbox/protocols';
import type { Enbox } from '@enbox/api';

import { DemoGrantsProtocol } from './grants-protocol';
import { DemoNotesProtocol, DemoTagsProtocol } from './notes-tags-protocols';

/**
 * Installs all required protocols using `TypedEnbox.configure()`.
 *
 * `configure()` is idempotent — it deep-compares the existing installation
 * and skips re-configuration when the definition is unchanged.
 *
 * Install order matters for protocols that compose via `uses`: the used
 * protocol must be installed before the protocol that references it.
 *
 *   - SocialGraph is installed first (Profile and Lists both `use` it).
 *   - DemoNotes is installed before DemoTags (tags `$ref` notes).
 */
export const installProtocols = async (enbox: Enbox): Promise<boolean> => {
  try {
    // Install dependency protocols first (no `uses` composition dependencies).
    const socialGraph = enbox.using(SocialGraphProtocol);
    const { status: sgStatus } = await socialGraph.configure();
    console.info(`${socialGraph.protocol}: ${sgStatus.detail}`);

    const connect = enbox.using(ConnectProtocol);
    const { status: cStatus } = await connect.configure();
    console.info(`${connect.protocol}: ${cStatus.detail}`);

    // Now install protocols that compose with the ones above via `uses`.
    const profile = enbox.using(ProfileProtocol);
    const { status: pStatus } = await profile.configure();
    console.info(`${profile.protocol}: ${pStatus.detail}`);

    const lists = enbox.using(ListsProtocol);
    const { status: lStatus } = await lists.configure();
    console.info(`${lists.protocol}: ${lStatus.detail}`);

    // Demo protocols for the mission-ready scenarios.
    //
    // NOTES must be installed BEFORE TAGS: tags declares
    // `uses: { notes: '…/demo-notes' }` and `$ref: 'notes:note'`, so the
    // tags configuration will fail unless the notes protocol is installed
    // first.
    const demoNotes = enbox.using(DemoNotesProtocol);
    const { status: dnStatus } = await demoNotes.configure();
    console.info(`${demoNotes.protocol}: ${dnStatus.detail}`);

    const demoTags = enbox.using(DemoTagsProtocol);
    const { status: dtStatus } = await demoTags.configure();
    console.info(`${demoTags.protocol}: ${dtStatus.detail}`);

    const demoGrants = enbox.using(DemoGrantsProtocol);
    const { status: dgStatus } = await demoGrants.configure();
    console.info(`${demoGrants.protocol}: ${dgStatus.detail}`);
  } catch (e) {
    console.error('protocol installation failed', e);
    return false;
  }
  return true;
};
