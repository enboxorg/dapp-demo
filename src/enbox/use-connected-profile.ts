import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { FocusBoardRepository, type FocusBoardProfile } from "@/lib/focus-board-repository";
import { makeFocusBoardService } from "@/lib/focus-board-service";
import { PROFILE_UPDATED_EVENT } from "@/lib/profile-events";

import { runEnboxPromise } from "./effect/runtime";
import { startEffectStream } from "./effect/subscription";
import { useEnbox } from "./use-enbox";

export function useConnectedProfile() {
  const { enbox, did, isDelegateSession } = useEnbox();
  const [profile, setProfile] = useState<FocusBoardProfile>();
  const [avatarUrl, setAvatarUrl] = useState<string>();
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const avatarUrlRef = useRef<string>();

  const repository = useMemo(() => {
    if (!enbox || !did) {
      return undefined;
    }
    return makeFocusBoardService(new FocusBoardRepository(enbox, { connectedDid: did, isDelegateSession }));
  }, [did, enbox, isDelegateSession]);

  const setNextAvatarUrl = useCallback((nextUrl?: string) => {
    if (avatarUrlRef.current) {
      URL.revokeObjectURL(avatarUrlRef.current);
    }
    avatarUrlRef.current = nextUrl;
    setAvatarUrl(nextUrl);
  }, []);

  const loadIdentity = useCallback(async () => {
    if (!repository) {
      setProfile(undefined);
      setNextAvatarUrl(undefined);
      setIsProfileLoading(false);
      return;
    }

    setIsProfileLoading(true);
    try {
      const nextProfile = await runEnboxPromise(repository.readProfile());
      setProfile(nextProfile);

      if (!nextProfile?.contextId) {
        setNextAvatarUrl(undefined);
        return;
      }

      const avatar = await runEnboxPromise(repository.readProfileAvatar(nextProfile.contextId));
      setNextAvatarUrl(avatar ? URL.createObjectURL(avatar.blob) : undefined);
    } catch (error) {
      console.info("Connected identity profile unavailable", error);
      setProfile(undefined);
      setNextAvatarUrl(undefined);
    } finally {
      setIsProfileLoading(false);
    }
  }, [repository, setNextAvatarUrl]);

  useEffect(() => {
    void loadIdentity();
  }, [loadIdentity]);

  useEffect(() => {
    if (!repository) {
      return undefined;
    }

    return startEffectStream(
      repository.profileEvents(),
      () => {
        void loadIdentity();
      },
      (error) => console.info("Connected identity profile subscription unavailable", error),
    );
  }, [loadIdentity, repository]);

  useEffect(() => {
    if (!repository || !profile?.contextId) {
      return undefined;
    }

    return startEffectStream(
      repository.profileAvatarEvents(profile.contextId),
      () => {
        void loadIdentity();
      },
      (error) => console.info("Connected identity avatar subscription unavailable", error),
    );
  }, [loadIdentity, profile?.contextId, repository]);

  useEffect(() => {
    const handleProfileUpdated = () => {
      void loadIdentity();
    };

    window.addEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
    return () => window.removeEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
  }, [loadIdentity]);

  useEffect(() => () => {
    if (avatarUrlRef.current) {
      URL.revokeObjectURL(avatarUrlRef.current);
    }
  }, []);

  return {
    did,
    profile,
    avatarUrl,
    displayName: profile?.displayName || "Unnamed identity",
    identityDetail: profile?.tagline || profile?.bio || profile?.location || "",
    identityKind: isDelegateSession ? "Wallet identity" : "Local identity",
    isProfileLoading,
  };
}

export function shortDid(did: string) {
  if (did.length <= 22) {
    return did;
  }
  return `${did.slice(0, 14)}...${did.slice(-6)}`;
}
