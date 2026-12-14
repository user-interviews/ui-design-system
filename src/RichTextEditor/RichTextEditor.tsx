import React, {
  forwardRef,
  useImperativeHandle,
  type AriaAttributes,
  type ForwardedRef,
  useEffect,
  useRef,
} from 'react';

import {
  Extension,
  type Editor,
  type Node as TipTapNode,
  type Mark,
} from '@tiptap/core';
import Bold from '@tiptap/extension-bold';
import Document from '@tiptap/extension-document';
import HardBreak from '@tiptap/extension-hard-break';
import Italic from '@tiptap/extension-italic';
import Link from '@tiptap/extension-link';
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { CharacterCount, Placeholder, UndoRedo } from '@tiptap/extensions';
import {
  Fragment,
  Slice,
  type MarkType,
  type Node as ProseMirrorNode,
} from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import classNames from 'classnames';
import sanitizeHtml from 'sanitize-html';

import { LoadingSkeleton } from '../LoadingSkeleton';
import { createActionHandlers } from './actionHandlers';
import { OneLineLimit } from './oneLineLimit';
import {
  RichTextEditorActions,
  RichTextEditorDefaultActionsArray,
} from './richTextEditorActions';
import RichTextEditorMenuBar from './RichTextEditorMenuBar';

import type { IOptions } from 'sanitize-html';

import './RichTextEditor.scss';

const editableAriaPluginKey = new PluginKey('richTextEditorAria');

const ExtendedLink = Link.extend({
  addKeyboardShortcuts() {
    const actionHandlers = createActionHandlers(this.editor);

    return {
      'Mod-k': actionHandlers.link,
    };
  },
});

function stripLinkMarks(fragment: Fragment, linkType: MarkType) {
  const nodes: ProseMirrorNode[] = [];

  fragment.forEach((node) => {
    const content = node.content.size
      ? stripLinkMarks(node.content, linkType)
      : node.content;

    nodes.push(
      node
        .copy(content)
        .mark(node.marks.filter((mark) => mark.type !== linkType)),
    );
  });

  return Fragment.fromArray(nodes);
}

const UnlinkOnlyLink = Link.configure({
  autolink: false,
  linkOnPaste: false,
}).extend({
  addPasteRules() {
    return [];
  },
});

const UnlinkOnlyPaste = Extension.create({
  name: 'unlinkOnlyPaste',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handlePaste: (view, event, slice) => {
            if (slice.content.size === 0) return false;

            const linkFreeSlice = new Slice(
              stripLinkMarks(
                slice.content,
                this.editor.schema.marks[RichTextEditorActions.LINK],
              ),
              slice.openStart,
              slice.openEnd,
            );
            const singleNode =
              linkFreeSlice.openStart === 0 &&
              linkFreeSlice.openEnd === 0 &&
              linkFreeSlice.content.childCount === 1
                ? linkFreeSlice.content.firstChild
                : null;

            this.editor.emit('paste', {
              editor: this.editor,
              event,
              slice: linkFreeSlice,
            });
            const transaction = singleNode
              ? view.state.tr.replaceSelectionWith(singleNode, false)
              : view.state.tr.replaceSelection(linkFreeSlice);

            view.dispatch(
              transaction
                .scrollIntoView()
                .setMeta('paste', true)
                .setMeta('uiEvent', 'paste'),
            );

            return true;
          },
        },
      }),
    ];
  },
});

export type RichTextEditorProps = {
  /**
   HTML attributes to allow while sanitizing the editor's content.
   If none provided then it uses sanitize-html's defaults
   https://github.com/apostrophecms/sanitize-html#default-options
  */
  allowedAttributes?: IOptions['allowedAttributes'];
  /**
   HTML tags to allow while sanitizing the editor's content.
   If none provided then it uses sanitize-html's defaults
   https://github.com/apostrophecms/sanitize-html#default-options
  */
  allowedTags?: string[];
  /**
    ARIA attributes for the editor. Use ariaAttributesTarget to apply them
    to the editable textbox.
  */
  ariaAttributes?: AriaAttributes;
  /** Where ariaAttributes are applied. Defaults to the field wrapper. */
  ariaAttributesTarget?: 'wrapper' | 'editable';
  /**
   Which actions to include in the taskbar. Available as constants.
   Current options are BOLD, ITALIC, LINK, UNLINK, UNORDERED_LIST and ORDERED_LIST
  */
  availableActions?: (typeof RichTextEditorActions)[keyof typeof RichTextEditorActions][];
  characterLimit?: number;
  className?: string;
  /**
   Custom extensions that provide functionality related to app features beyond
   the responsibility of the text editor itself. An example of such an extension
   would be template variables as the requirements of implementation would rely on
   other code processing them. Not yet supported extensions which relate solely
   to the text editor should be added via a pull request and used via `availableActions`.
   https://tiptap.dev/docs/editor/guide/custom-extensions
  */
  customExtensions?: (Extension | TipTapNode | Mark)[];
  editable?: boolean;
  hasErrors?: boolean;
  id: string;
  /**
   HTML provided to initialize the editor's content
  */
  initialValue?: string;
  isOneLine?: boolean;
  placeholder?: string;
  /**
    Callback function to call with sanitized HTML when editor state changes
  */
  onChange: (arg0: string) => void;
};

export type RichTextEditorRef = {
  setContent: (content: string | null) => void;
};

function RichTextEditorCharacterCount({
  characterLimit,
  editor,
}: {
  characterLimit: number;
  editor: Editor;
}) {
  const characterCount = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) =>
      currentEditor.storage.characterCount.characters(),
  });

  return (
    <p className="RichTextEditor__character-count">
      {characterCount}/{characterLimit}
    </p>
  );
}

function getSanitizedEditorHtml(
  editor: Editor,
  allowedAttributes?: IOptions['allowedAttributes'],
  allowedTags?: string[],
) {
  const html = editor.isEmpty ? '' : editor.getHTML();

  // If allowedAttributes or allowedTags aren't passed, use sanitize-html's
  // defaults by leaving that key out of the options.
  const options: IOptions = {};

  if (allowedAttributes) {
    options.allowedAttributes = allowedAttributes;
  }

  if (allowedTags) {
    options.allowedTags = allowedTags;
  }

  return sanitizeHtml(html, options);
}

const RichTextEditor = forwardRef(
  (
    {
      allowedAttributes,
      allowedTags,
      ariaAttributes,
      ariaAttributesTarget = 'wrapper',
      availableActions = RichTextEditorDefaultActionsArray,
      editable = true,
      characterLimit,
      className,
      hasErrors,
      id,
      initialValue,
      isOneLine,
      onChange,
      placeholder,
      customExtensions = [],
    }: RichTextEditorProps,
    ref: ForwardedRef<RichTextEditorRef>,
  ) => {
    const oneLineExtension = isOneLine ? [OneLineLimit] : [];
    const unlinkOnlyExtension =
      availableActions.includes(RichTextEditorActions.UNLINK) &&
      !availableActions.includes(RichTextEditorActions.LINK)
        ? [UnlinkOnlyPaste]
        : [];

    const requiredExtensions = [
      Document,
      Text,
      UndoRedo,
      HardBreak,
      Paragraph,
      ListItem,
      Placeholder.configure({
        placeholder,
      }),
      CharacterCount.configure({
        limit: characterLimit,
      }),
    ];

    const optionalExtensions = [
      {
        name: RichTextEditorActions.BOLD,
        config: Bold,
      },
      {
        name: RichTextEditorActions.ITALIC,
        config: Italic,
      },
      {
        name: RichTextEditorActions.LINK,
        config: availableActions.includes(RichTextEditorActions.LINK)
          ? ExtendedLink
          : UnlinkOnlyLink,
      },
      {
        name: RichTextEditorActions.UNORDERED_LIST,
        config: BulletList,
      },
      {
        name: RichTextEditorActions.ORDERED_LIST,
        config: OrderedList,
      },
    ]
      // The Link extension provides both the link and unlink commands.
      .filter(
        (extension) =>
          availableActions.includes(extension.name) ||
          (extension.name === RichTextEditorActions.LINK &&
            availableActions.includes(RichTextEditorActions.UNLINK)),
      )
      .map((extension) => extension.config);

    const editorExtensions = [
      ...requiredExtensions,
      ...optionalExtensions,
      ...oneLineExtension,
      ...unlinkOnlyExtension,
      ...customExtensions,
    ];

    const pendingContentRef = useRef<{ content: string | null } | null>(null);
    const hasEmittedInitialContentRef = useRef(false);
    const editableAriaAttributesRef = useRef<Record<string, string>>({});
    const ariaAttributesOnEditable = ariaAttributesTarget === 'editable';

    const editor = useEditor({
      extensions: editorExtensions,
      content: initialValue,
      onUpdate: ({ editor: ttEditor }) => {
        hasEmittedInitialContentRef.current = true;
        onChange(
          getSanitizedEditorHtml(ttEditor, allowedAttributes, allowedTags),
        );
      },
      editable,
      immediatelyRender: false,
    });

    useImperativeHandle(
      ref,
      () => ({
        setContent: (content: string | null) => {
          if (editor) {
            hasEmittedInitialContentRef.current = true;
            editor.commands.setContent(content, { emitUpdate: true });
            return;
          }

          pendingContentRef.current = { content };
        },
      }),
      [editor],
    );

    useEffect(() => {
      if (!editor || hasEmittedInitialContentRef.current) return;

      hasEmittedInitialContentRef.current = true;

      if (pendingContentRef.current) {
        const { content } = pendingContentRef.current;
        pendingContentRef.current = null;
        editor.commands.setContent(content, { emitUpdate: true });
        return;
      }

      if (initialValue) {
        onChange(
          getSanitizedEditorHtml(editor, allowedAttributes, allowedTags),
        );
      }
      // The initial value should only be emitted once, after the editor exists.
      // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [editor]);

    useEffect(() => {
      if (editor) {
        editor.setEditable(editable, false);
      }
    }, [editor, editable]);

    useEffect(() => {
      if (!editor || !ariaAttributesOnEditable) return;

      editableAriaAttributesRef.current = Object.fromEntries(
        Object.entries(ariaAttributes ?? {})
          .filter(([, value]) => value != null)
          .map(([name, value]) => [name, String(value)]),
      );
      editor.view.updateState(editor.state);
    }, [editor, ariaAttributes, ariaAttributesOnEditable]);

    useEffect(() => {
      if (!editor || !ariaAttributesOnEditable) return;

      const { view } = editor;
      let extensionAttributes = view.props.attributes;
      let active = true;
      const attributes = (state: EditorState) => ({
        ...(typeof extensionAttributes === 'function'
          ? extensionAttributes(state)
          : extensionAttributes),
        ...editableAriaAttributesRef.current,
      });
      const applyAttributes = () => {
        if (!active || view.isDestroyed || view.props.attributes === attributes)
          return;

        extensionAttributes = view.props.attributes;
        view.setProps({ attributes });
      };

      // Tiptap can replace the view's attributes when an extension sets options.
      // Reapply after the current view update without changing editor.options.
      const scheduleAttributes = () => {
        if (view.props.attributes !== attributes)
          queueMicrotask(applyAttributes);
      };
      editor.registerPlugin(
        new Plugin({
          key: editableAriaPluginKey,
          view: () => {
            scheduleAttributes();
            return { update: scheduleAttributes };
          },
        }),
      );
      applyAttributes();
      return () => {
        active = false;
        editor.unregisterPlugin(editableAriaPluginKey);
        if (!view.isDestroyed && view.props.attributes === attributes) {
          view.setProps({ attributes: extensionAttributes });
        }
      };
    }, [editor, ariaAttributesOnEditable]);

    return editor ? (
      <div className="RichTextEditor" id={id}>
        {availableActions.length > 0 && (
          <RichTextEditorMenuBar
            availableActions={availableActions}
            editable={editable}
            editor={editor}
          />
        )}
        <EditorContent
          className={classNames(
            className,
            'RichTextEditor__field',
            { 'RichTextEditor__field--error': hasErrors },
            {
              'RichTextEditor__field--without-menu-bar':
                availableActions.length === 0,
            },
          )}
          editor={editor}
          role={ariaAttributesOnEditable ? undefined : 'textbox'}
          {...(ariaAttributesOnEditable ? undefined : ariaAttributes)}
        />
        {!!characterLimit && (
          <RichTextEditorCharacterCount
            characterLimit={characterLimit}
            editor={editor}
          />
        )}
      </div>
    ) : (
      <>
        <LoadingSkeleton height={40} />
        <LoadingSkeleton height={70} />
      </>
    );
  },
);

RichTextEditor.displayName = 'RichTextEditor';

export default RichTextEditor;
