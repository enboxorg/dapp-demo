import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Typography } from "./ui/typography";
import { useEnbox } from "@/enbox";
import { drlReadProtocolJson, drlReadProtocolUrl } from "@/enbox/drls";
import { toastError, toastSuccess } from "@/lib/utils";
import { Loader2Icon, UserIcon } from "lucide-react";
import { Label } from "./ui/label";
import { ProfileProtocol } from "@enbox/protocols";

export const ProfileSettings = () => {
  const { enbox, did } = useEnbox();
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdated, setIsUpdated] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [hasProfileName, setHasProfileName] = useState(false);
  const [profileRecordId, setProfileRecordId] = useState<string | undefined>();
  const [avatarFileInput, setAvatarInput] = useState<File | undefined>();
  const [avatarLoadError, setAvatarLoadError] = useState<string | undefined>();
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const profile = useMemo(() => enbox ? enbox.using(ProfileProtocol) : undefined, [enbox]);
  const profileUri = ProfileProtocol.definition.protocol;

  useEffect(() => {
    if (did) {
      loadProfile();
    }
  }, [did]);

  if (!enbox || !did) {
    return <>Enbox not initialized</>;
  }

  const loadProfile = async () => {
    try {
      const profileRecord = await drlReadProtocolJson(did, profileUri, "profile");
      setDisplayName(profileRecord?.displayName);
      setHasProfileName(true);
    } catch (e) {
      console.info("fail to load profile, it's ok if it's not found", e);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    setAvatarInput(file);
    setIsUpdated(true);
  };

  const handleDisplayNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (displayName === e.target.value) {
      return;
    }
    setDisplayName(e.target.value);
    setIsUpdated(true);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!profile) { return; }
    setIsLoading(true);

    try {
      // Query for an existing profile record to avoid creating duplicates.
      const { records } = await profile.records.query('profile');
      const existingRecord = records && records.length > 0 ? records[0] : undefined;
      const profileData = existingRecord
        ? { ...(await existingRecord.data.json() as Record<string, unknown>), displayName }
        : { displayName };

      if (existingRecord) {
        // Update the existing record instead of creating a new one.
        const { status, record: updatedRecord } = await existingRecord.update({
          data      : profileData,
          published : true,
        });
        if (status.code === 202) {
          setProfileRecordId(updatedRecord.id);
          await updatedRecord.send();
        }
      } else {
        // No existing record — create a new one.
        const { status, record } = await profile.records.create('profile', {
          data      : profileData,
          published : true,
          recipient : did,
        });
        if (status.code === 202 && record) {
          setProfileRecordId(record.id);
          await record.send();
        }
      }

      await setProfileImage();

      setIsUpdated(false);
      toastSuccess("Profile updated");
    } catch (e) {
      console.error(e);
      toastError("There was a problem saving your profile info", e);
    }

    setIsLoading(false);
  };

  const setProfileImage = async () => {
    const file = avatarFileInput;
    if (!file) {
      return;
    }

    let record;
    const blob = file ? new Blob([file], { type: file.type }) : undefined;
    try {
      if (blob) {
        record = await createAvatarImage(blob);
      }
    } catch (e) {
      console.log(e);
      toastError("There was a problem saving your profile image", e);
    }
    return record;
  };

  const createAvatarImage = async (blob: Blob) => {
    if (!profile) { return; }

    const { record, status } = await profile.records.create('profile/avatar', {
      data            : blob,
      published       : true,
      recipient       : did,
      dataFormat      : blob.type as 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp',
      ...(profileRecordId ? { parentContextId: profileRecordId } : {}),
    });

    console.info({ record, status });
    record?.send();

    return record;
  };

  return (
    <>
      <Typography variant="h2" className="my-4">
        My Profile Settings
      </Typography>
      <form onSubmit={handleSubmit}>
        <div className="flex gap-4 items-center m-4">
          <div className="relative w-32 h-32">
            {avatarFileInput ? (
              <img
                src={URL.createObjectURL(avatarFileInput)}
                alt="Avatar"
                className="rounded-full w-full h-full object-cover cursor-pointer"
                onClick={() => avatarInputRef.current?.click()}
              />
            ) : hasProfileName && !avatarLoadError ? (
              <img
                src={drlReadProtocolUrl(did, profileUri, "profile/avatar")}
                alt="Avatar"
                onError={(e) => setAvatarLoadError(e.type)}
                className="rounded-full w-full h-full object-cover cursor-pointer"
                onClick={() => avatarInputRef.current?.click()}
              />
            ) : (
              <div
                className="rounded-full w-full h-full object-cover cursor-pointer"
                onClick={() => avatarInputRef.current?.click()}
              >
                <UserIcon className="w-full h-full" />
              </div>
            )}
            <Input
              type="file"
              id="avatar"
              className="hidden"
              ref={avatarInputRef}
              onChange={handleFileChange}
            />
          </div>
          <div>
            <Label htmlFor="displayName">Display Name</Label>
            <Input
              id="displayName"
              placeholder="John Smith"
              value={displayName}
              required
              onChange={handleDisplayNameChange}
              disabled={isLoading}
            />
          </div>
        </div>
        <div className="text-right">
          <Button type="submit" disabled={!isUpdated || isLoading}>
            Save{" "}
            {isLoading ? (
              <Loader2Icon className="w-4 h-4 mr-2 animate-spin" />
            ) : null}
          </Button>
        </div>
      </form>
    </>
  );
};
