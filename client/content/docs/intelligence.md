# Grounded inquiries

Intelligence presents a single question and its supporting evidence together. Use it when you need to verify one claim without continuing an existing conversation.

## Run an inquiry

Open **Intelligence → Grounded inquiry** with query access. Ask a question that names the source, such as **On which day does the Juniper team review the log?** Choose **Run inquiry**. Read **Answer** alongside **Supporting evidence** and open the source version to check the day.

In local evaluation, **Find supporting evidence** depends on the preview library and can return no matches. To try the same question with a file, use the [Assistant attachment example](/docs/quickstart).

## Understand the result

The live form sends a fresh [Assistant](/docs/assistant) message with external search disabled. It does not call the separate [Reasoning service](/docs/reasoning). If the answer is unavailable, check the workspace model and try the same terms in Enterprise Search.
