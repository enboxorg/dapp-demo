import {
  ConnectProtocol,
  ListsProtocol,
  ProfileProtocol,
  SocialGraphProtocol,
} from '@enbox/protocols';
import type { Web5 } from '@enbox/api';

/**
 * Installs all required protocols using `TypedWeb5.configure()`.
 *
 * `configure()` is idempotent — it deep-compares the existing installation
 * and skips re-configuration when the definition is unchanged.
 *
 * SocialGraph must be installed first because Profile and Lists both
 * declare `uses: { social: '…/social-graph' }`.
 */
export const installProtocols = async (web5: Web5): Promise<boolean> => {
  try {
    // Install dependency protocols first (no `uses` composition dependencies).
    const socialGraph = web5.using(SocialGraphProtocol);
    const { status: sgStatus } = await socialGraph.configure();
    console.info(`${socialGraph.protocol}: ${sgStatus.detail}`);

    const connect = web5.using(ConnectProtocol);
    const { status: cStatus } = await connect.configure();
    console.info(`${connect.protocol}: ${cStatus.detail}`);

    // Now install protocols that compose with the ones above via `uses`.
    const profile = web5.using(ProfileProtocol);
    const { status: pStatus } = await profile.configure();
    console.info(`${profile.protocol}: ${pStatus.detail}`);

    const lists = web5.using(ListsProtocol);
    const { status: lStatus } = await lists.configure();
    console.info(`${lists.protocol}: ${lStatus.detail}`);
  } catch (e) {
    console.error('protocol installation failed', e);
    return false;
  }
  return true;
};
