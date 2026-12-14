import React, { useEffect, useRef, useState } from 'react';

import { RichTextEditor, RichTextEditorActions } from '.';
import Button from '../Button';
import { type RichTextEditorRef } from './RichTextEditor';
import mdx from './RichTextEditor.mdx';

export default {
  title: 'Components/RichTextEditor',
  component: RichTextEditor,
  parameters: {
    docs: {
      page: mdx,
    },
  },
};

const editorLabel = { 'aria-label': 'Rich text editor' };

export function Default() {
  return (
    <RichTextEditor
      ariaAttributes={editorLabel}
      ariaAttributesTarget="editable"
      id="text-editor"
      onChange={() => null}
    />
  );
}

export function ARIAAttributes() {
  return (
    <RichTextEditor
      ariaAttributes={{
        'aria-label': 'Rich Text Editor',
        'aria-required': true,
      }}
      ariaAttributesTarget="editable"
      id="text-editor"
      onChange={() => null}
    />
  );
}

export function AvailableActions() {
  return (
    <RichTextEditor
      ariaAttributes={editorLabel}
      ariaAttributesTarget="editable"
      availableActions={[
        RichTextEditorActions.BOLD,
        RichTextEditorActions.ITALIC,
      ]}
      id="text-editor"
      onChange={() => null}
    />
  );
}

export function LinkOnlyActions() {
  return (
    <RichTextEditor
      ariaAttributes={editorLabel}
      ariaAttributesTarget="editable"
      availableActions={[RichTextEditorActions.LINK]}
      id="link-only-editor"
      initialValue="<p>Select this text and add a link.</p>"
      onChange={() => null}
    />
  );
}

export function UnlinkOnlyActions() {
  return (
    <RichTextEditor
      ariaAttributes={editorLabel}
      ariaAttributesTarget="editable"
      availableActions={[RichTextEditorActions.UNLINK]}
      id="unlink-only-editor"
      initialValue="<p><a href='https://example.com'>Existing linked text</a> followed by plain text. Select the link to unlink it, type at its boundary, paste a URL, or drag it to test unlink-only behavior.</p>"
      onChange={() => null}
    />
  );
}

export function NoActions() {
  return (
    <RichTextEditor
      ariaAttributes={editorLabel}
      ariaAttributesTarget="editable"
      availableActions={[]}
      id="no-actions-editor"
      initialValue="<p>This editor has no formatting toolbar.</p>"
      onChange={() => null}
    />
  );
}

export function CharacterLimit() {
  return (
    <RichTextEditor
      ariaAttributes={editorLabel}
      ariaAttributesTarget="editable"
      characterLimit={140}
      id="text-editor"
      onChange={() => null}
    />
  );
}

export function OneLine() {
  return (
    <RichTextEditor
      ariaAttributes={editorLabel}
      ariaAttributesTarget="editable"
      id="text-editor"
      isOneLine
      onChange={() => null}
    />
  );
}

export function EditableToggle() {
  const [editable, setEditable] = useState(false);

  return (
    <>
      <Button onClick={() => setEditable((current) => !current)}>
        {editable ? 'Make read-only' : 'Make editable'}
      </Button>
      <RichTextEditor
        ariaAttributes={editorLabel}
        ariaAttributesTarget="editable"
        editable={editable}
        id="editable-toggle-editor"
        initialValue="<p>Toggle the editor between read-only and editable.</p>"
        onChange={() => null}
      />
    </>
  );
}

export function InitialValueAndSanitization() {
  const [value, setValue] = useState('');

  return (
    <>
      <RichTextEditor
        allowedTags={['p']}
        ariaAttributes={editorLabel}
        ariaAttributesTarget="editable"
        id="initial-value-editor"
        initialValue="<p><strong>Hello</strong> from the initial value.</p><script>bad()</script>"
        onChange={setValue}
      />
      <p>Sanitized HTML:</p>
      <pre>{value}</pre>
    </>
  );
}

export function Error() {
  return (
    <RichTextEditor
      ariaAttributes={editorLabel}
      ariaAttributesTarget="editable"
      hasErrors
      id="text-editor"
      onChange={() => null}
    />
  );
}

export function SetContent() {
  const ref = useRef<RichTextEditorRef>(null);

  const handleClick = () => {
    if (ref.current && ref.current.setContent) ref.current.setContent('Oh hey');
  };

  return (
    <>
      <Button onClick={handleClick}>Set content to "Oh hey"</Button>
      <RichTextEditor
        ariaAttributes={editorLabel}
        ariaAttributesTarget="editable"
        id="text-editor"
        ref={ref}
        onChange={() => null}
      />
    </>
  );
}

export function SetContentBeforeEditorReady() {
  const ref = useRef<RichTextEditorRef>(null);

  useEffect(() => {
    ref.current?.setContent(
      '<p>This content was queued before the editor was ready.</p>',
    );
  }, []);

  return (
    <RichTextEditor
      ariaAttributes={editorLabel}
      ariaAttributesTarget="editable"
      id="queued-content-editor"
      ref={ref}
      onChange={() => null}
    />
  );
}

export function ClearContentWithRef() {
  const ref = useRef<RichTextEditorRef>(null);

  return (
    <>
      <Button onClick={() => ref.current?.setContent(null)}>
        Clear content
      </Button>
      <RichTextEditor
        ariaAttributes={editorLabel}
        ariaAttributesTarget="editable"
        id="clear-content-editor"
        initialValue="<p>Clear this content with the button.</p>"
        ref={ref}
        onChange={() => null}
      />
    </>
  );
}
