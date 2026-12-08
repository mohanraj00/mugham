# Prompt cookbook

Use these prompts to make screen data for synthetic applications. Each chapter gives a system prompt, the bounds of the page, sample questions, and example answers. It also shows how to correct a refused answer. See the [adaptive screens guide](../guides/adaptive.md) for the rules of Fill, Arrange, and Compose.

## Use a prompt

1. Copy the full system prompt into the system instruction field of any chat model. In a chat with only a message field, put the prompt at the start of the chat.
2. Send a question from the chapter as the next message.
3. Open the try-it page and paste the JSON answer in **Model output**. Select **Render answer**.
4. If the page refuses the output and shows a correction message, send that message to the model in the same chat. Ask for the full JSON object again. Paste the new answer and render it.

You can also select a question and use **Load sample** to try an example without a model.

## Products

- Use product facts to explain loans and bind checked account data. [Library desk](01-library-desk.md)
- Ask for confirmation before a departure change. [Trip planner](02-trip-planner.md)
- Show one source as a chart and a table, with two checked totals. [Home energy monitor](03-home-energy.md)
- Group work orders in a wide area and show the parts and schedule. [Field service desk](04-field-service.md)
- Choose between two regions or keep the default view. [Recipe and meal planner](05-meal-planner.md)

## Sample outputs

Each sample output is a written example. Codex with the model gpt-6.2-sol wrote the outputs together with the prompts and the tests on 8 December 2026. No run of a system prompt on a model made them. Thus they show the form of a good answer, and not what a model gives for the prompt. The examples and the page data are synthetic. The tests check the examples against the current kit contracts.

The tests compare the sample sentences with product facts and binding text. A model can express the same facts in other words.

The prompt is not a security control. The surface checks the output, and the application checks the authority of the person to read data or use an action.
