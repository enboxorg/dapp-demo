import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2Icon, Trash2Icon, TagIcon, PlusIcon, Trash } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Typography } from "@/components/ui/typography";
import { useEnbox } from "@/enbox";
import {
  DemoNotesProtocol,
  DemoTagsProtocol,
} from "@/enbox/notes-tags-protocols";
import type { NoteData, TagData } from "@/enbox/notes-tags-protocols";
import { toastError, toastSuccess } from "@/lib/utils";

interface NoteRecord {
  id: string;
  title: string;
  body: string;
}

interface TagRecord {
  id: string;
  label: string;
  noteId: string;
  parentContextId?: string;
}

/**
 * Cross-protocol composition demo (NOTES + TAGS).
 *
 * Exercises the F4 #298 fix end-to-end:
 *  1. Create a note in protocol A (`demo-notes`).
 *  2. Attach one or more tags under it in protocol B (`demo-tags`). Tags
 *     reference notes via `uses` + `$ref` and carry the note's recordId
 *     as `parentContextId`.
 *  3. Delete the note with `prune: true`.
 *  4. Observe: tag records survive the prune cascade. Pre-#298, the
 *     tags would have been hard-deleted along with the note even though
 *     they live in a separate protocol.
 *
 * Tagged `data-testid` attributes let the `agent-browser` validator
 * drive the flow deterministically without DOM heuristics.
 */
export const NotesAndTagsPage: React.FC = () => {
  const { enbox, protocolsInitialized } = useEnbox();

  const notesApi = useMemo(
    () => (enbox && protocolsInitialized ? enbox.using(DemoNotesProtocol) : undefined),
    [enbox, protocolsInitialized],
  );
  const tagsApi = useMemo(
    () => (enbox && protocolsInitialized ? enbox.using(DemoTagsProtocol) : undefined),
    [enbox, protocolsInitialized],
  );

  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [tags, setTags] = useState<TagRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  const [tagNoteId, setTagNoteId] = useState('');
  const [tagLabel, setTagLabel] = useState('');

  const reload = useCallback(async (): Promise<void> => {
    if (!notesApi || !tagsApi) { return; }
    setIsLoading(true);
    try {
      const [{ records: noteRecords }, { records: tagRecords }] = await Promise.all([
        notesApi.records.query('note'),
        tagsApi.records.query('note/tag'),
      ]);

      const loadedNotes: NoteRecord[] = [];
      if (noteRecords) {
        for (const r of noteRecords) {
          const data = await r.data.json() as NoteData;
          loadedNotes.push({ id: r.id, title: data.title, body: data.body });
        }
      }

      const loadedTags: TagRecord[] = [];
      if (tagRecords) {
        for (const r of tagRecords) {
          const data = await r.data.json() as TagData;
          loadedTags.push({
            id              : r.id,
            label           : data.label,
            noteId          : data.noteId,
            parentContextId : (r as { parentId?: string }).parentId,
          });
        }
      }

      setNotes(loadedNotes);
      setTags(loadedTags);
    } catch (error) {
      toastError('Failed to load notes / tags', error);
    }
    setIsLoading(false);
  }, [notesApi, tagsApi]);

  useEffect(() => {
    if (protocolsInitialized) {
      void reload();
    }
  }, [protocolsInitialized, reload]);

  const createNote = async (): Promise<void> => {
    if (!notesApi) { return; }
    if (!noteTitle.trim()) { return; }
    setIsLoading(true);
    try {
      const { status, record } = await notesApi.records.create('note', {
        data: { title: noteTitle.trim(), body: noteBody.trim() },
      });
      if (status.code === 202 && record) {
        await record.send();
        setNoteTitle('');
        setNoteBody('');
        toastSuccess('Note created');
      } else {
        toastError('Note create failed', new Error(status.detail));
      }
      await reload();
    } catch (error) {
      toastError('Note create failed', error);
    } finally {
      setIsLoading(false);
    }
  };

  const addTag = async (): Promise<void> => {
    if (!tagsApi) { return; }
    if (!tagNoteId || !tagLabel.trim()) { return; }

    setIsLoading(true);
    try {
      const { status, record } = await tagsApi.records.create('note/tag', {
        parentContextId: tagNoteId,
        data: { label: tagLabel.trim(), noteId: tagNoteId },
      });
      if (status.code === 202 && record) {
        await record.send();
        toastSuccess(`Tag '${tagLabel.trim()}' attached`);
        setTagLabel('');
      } else {
        toastError('Tag create failed', new Error(status.detail));
      }
      await reload();
    } catch (error) {
      toastError('Tag create failed', error);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Delete a note with `prune: true` — this is the operation whose
   * cascade was mis-scoped pre-#298.
   */
  const pruneNote = async (noteId: string): Promise<void> => {
    if (!notesApi) { return; }
    setIsLoading(true);
    try {
      const { record, status } = await notesApi.records.read('note', {
        filter: { recordId: noteId },
      });
      if (status.code >= 200 && status.code < 300 && record) {
        const { record: deletedRecord, status: delStatus } = await record.delete({ prune: true });
        if (delStatus.code < 200 || delStatus.code >= 300) {
          toastError('Prune failed', new Error(delStatus.detail));
        } else {
          await deletedRecord.send();
          toastSuccess('Note pruned', 'Tags should still be visible below.');
        }
      }
      await reload();
    } catch (error) {
      toastError('Prune failed', error);
    } finally {
      setIsLoading(false);
    }
  };

  const deleteTag = async (tagId: string): Promise<void> => {
    if (!tagsApi) { return; }
    setIsLoading(true);
    try {
      const { record, status } = await tagsApi.records.read('note/tag', {
        filter: { recordId: tagId },
      });
      if (status.code >= 200 && status.code < 300 && record) {
        const { record: deleted } = await record.delete();
        await deleted.send();
      }
      await reload();
    } catch (error) {
      toastError('Tag delete failed', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!enbox) {
    return <>Enbox not connected.</>;
  }
  if (!protocolsInitialized) {
    return (
      <div className="flex items-center gap-2">
        <Loader2Icon className="h-4 w-4 animate-spin" />
        <Typography variant="p">Installing protocols…</Typography>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-2xl" data-testid="notes-tags-page">
      <Typography variant="h1">Notes + Tags (cross-protocol)</Typography>
      <Typography variant="muted">
        Two protocols linked via <code>$ref</code>: notes live in protocol A
        (<code>demo-notes</code>), tags live in protocol B (<code>demo-tags</code>).
        Tags are written with <code>parentContextId</code> pointing at a note
        in the <em>other</em> protocol, which is the pattern the{' '}
        <a
          className="underline"
          href="https://github.com/enboxorg/enbox/issues/298"
          target="_blank"
          rel="noreferrer"
        >
          #298 prune-scoping fix
        </a>{' '}
        addresses. With the fix applied, pruning a note will not cascade into
        <code> demo-tags</code>. Until the fix is published, the cascade still
        wipes tags — exercising the demo reproduces the bug.
      </Typography>

      <section className="space-y-2 border rounded p-4" data-testid="notes-section">
        <Typography variant="h3">Notes (protocol A)</Typography>
        <div className="flex flex-col gap-2">
          <Label htmlFor="note-title">Title</Label>
          <Input
            id="note-title"
            data-testid="note-title-input"
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
            placeholder="e.g. VAL-DEMO-009-123"
          />
          <Label htmlFor="note-body">Body</Label>
          <Input
            id="note-body"
            data-testid="note-body-input"
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder="optional body"
          />
          <Button
            onClick={createNote}
            disabled={isLoading || !noteTitle.trim()}
            data-testid="note-create-submit"
          >
            <PlusIcon className="mr-2 h-4 w-4" /> Create note
          </Button>
        </div>
        <ul className="space-y-2" data-testid="notes-list">
          {notes.map((n) => (
            <li
              key={n.id}
              className="flex items-center justify-between gap-2 rounded border p-2"
              data-testid={`note-row-${n.id}`}
            >
              <div>
                <div className="font-semibold" data-testid={`note-title-${n.id}`}>
                  {n.title}
                </div>
                <div className="text-xs text-muted-foreground font-mono break-all">{n.id}</div>
                {n.body && <div className="text-sm">{n.body}</div>}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setTagNoteId(n.id)}
                  data-testid={`note-pick-${n.id}`}
                >
                  <TagIcon className="h-4 w-4 mr-1" /> Tag
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => pruneNote(n.id)}
                  data-testid={`note-prune-${n.id}`}
                >
                  <Trash2Icon className="h-4 w-4 mr-1" /> Prune
                </Button>
              </div>
            </li>
          ))}
          {notes.length === 0 && (
            <li className="text-sm text-muted-foreground" data-testid="notes-empty">
              (no notes yet)
            </li>
          )}
        </ul>
      </section>

      <section className="space-y-2 border rounded p-4" data-testid="tags-section">
        <Typography variant="h3">Tags (protocol B)</Typography>
        <Typography variant="muted">
          Pick a note above to tag, or paste a note recordId manually:
        </Typography>
        <div className="flex flex-col gap-2">
          <Label htmlFor="tag-note-id">Note recordId</Label>
          <Input
            id="tag-note-id"
            data-testid="tag-note-id-input"
            value={tagNoteId}
            onChange={(e) => setTagNoteId(e.target.value)}
            placeholder="note recordId"
          />
          <Label htmlFor="tag-label">Tag label</Label>
          <Input
            id="tag-label"
            data-testid="tag-label-input"
            value={tagLabel}
            onChange={(e) => setTagLabel(e.target.value)}
            placeholder="e.g. urgent"
          />
          <Button
            onClick={addTag}
            disabled={isLoading || !tagNoteId || !tagLabel.trim()}
            data-testid="tag-create-submit"
          >
            <PlusIcon className="mr-2 h-4 w-4" /> Attach tag
          </Button>
        </div>
        <ul className="space-y-1" data-testid="tags-list">
          {tags.map((t) => (
            <li
              key={t.id}
              className="flex items-center justify-between rounded border p-2 text-sm"
              data-testid={`tag-row-${t.id}`}
              data-note-id={t.noteId}
            >
              <div>
                <span className="font-semibold">{t.label}</span>
                <span className="text-muted-foreground ml-2 font-mono">→ {t.noteId}</span>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => deleteTag(t.id)}
                data-testid={`tag-delete-${t.id}`}
              >
                <Trash className="h-4 w-4" />
              </Button>
            </li>
          ))}
          {tags.length === 0 && (
            <li className="text-sm text-muted-foreground" data-testid="tags-empty">
              (no tags yet)
            </li>
          )}
        </ul>
      </section>

      <Button
        variant="outline"
        onClick={reload}
        disabled={isLoading}
        data-testid="notes-tags-reload"
      >
        Reload
      </Button>
    </div>
  );
};
