# Quickstart

Attach a small text file in Axios Assistant and find a detail in the returned excerpt. The evaluation preview works without a model key.

## Open the evaluation workspace

On a desktop, open [Start your evaluation](/login/evaluation). Complete the form, review the consent options and select **Open evaluation workspace**. Keep the same tab open throughout this exercise.

> The site submits the registration form to the gateway. Preview conversations stay in this tab. Starting a new evaluation clears the previous preview.

## Add a source

Save the following example as `handover.txt` in a text editor.

```text
The Juniper team stores the weekly inspection log in cabinet R17.
The log is reviewed every Thursday.
```

1. Open **Applications → Axios Assistant**.
2. Expand **Context** below the question box. Scroll down if the file picker is below the fold.
3. Under **Attach a text excerpt**, choose `handover.txt`. Close **Context** and confirm the filename appears in the composer.

The attachment control accepts TXT, Markdown and CSV files up to 12,000 bytes. It supplies context for the question without publishing the file to Enterprise Search.

## Ask a question

Enter **Where does the Juniper team store the log?** and select **Send question**. Expand **handover.txt** in the reply. The excerpt should show both sentences, including **cabinet R17**.

![Assistant preview with handover.txt expanded to show the cabinet and review day](/docs-images/assistant.png "Expand the filename in the Assistant reply to read the matching passage.")

The preview matches words in the question against your text. If you see no match, confirm the attachment is still selected and ask about `Juniper`. To index the file and generate an answer with a configured model, follow [First source and answer](/docs/first-source).
