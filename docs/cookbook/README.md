# Prompt cookbook

Use these prompts to make screen data for synthetic applications. Each chapter gives a system prompt, the bounds of the page, sample questions, and example answers. It also shows how to correct a refused answer. See the [adaptive screens guide](../guides/adaptive.md) for the rules of Fill, Arrange, and Compose.

## Use a prompt

1. Copy the full system prompt into the system instruction field of any chat model. In a chat with only a message field, put the prompt at the start of the chat.
2. Send a question from the chapter as the next message.
3. Open the try-it page and paste the JSON answer in **Model output**. Select **Render answer**.
4. If the page refuses the output and shows a correction message, send that message to the model in the same chat. Ask for the full JSON object again. Paste the new answer and render it.

You can also select a question and use **Load sample** to try an example without a model.

## Products

- [Library desk](01-library-desk.md)
- Trip planner, not written yet
- Home energy monitor, not written yet
- Field service desk, not written yet
- Recipe and meal planner, not written yet

## Sample outputs

For this cookbook, the outputs are examples that were written with the cookbook, and no run of the prompt on a model made them. The examples and the page data are synthetic. The tests check the examples against the current kit contracts.

The prompt is not a security control. The surface checks the output, and the application checks the authority of the person to read data or use an action.
