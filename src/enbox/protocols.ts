import {
  ConnectProtocol,
  ListsProtocol,
  ProfileProtocol,
  SocialGraphProtocol,
} from '@enbox/protocols';
import type { Enbox } from '@enbox/api';

/**
 * Installs all required protocols using `TypedEnbox.configure()`.
 *
 * `configure()` is idempotent — it deep-compares the existing installation
 * and skips re-configuration when the definition is unchanged.
 *
 * SocialGraph must be installed first because Profile and Lists both
 * declare `uses: { social: '…/social-graph' }`.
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
  } catch (e) {
    console.error('protocol installation failed', e);
    return false;
  }
  return true;
};
