# Workflow runs

Workflow runs execute a sequence of actions selected by a person. Each step has a saved checkpoint.

## Create and run a workflow

In an organization workspace, open **Integrations → Workflow runs**. Choose up to four actions. Start with a read tool, such as listing documents, and supply the inputs shown for that tool. Select **Create workflow**.

Find the run in **Execution history** and select **Run next step**. Check its receipt and the latest tool response. Repeat for each remaining action.

## Approve a change

Synchronizing a connected source or creating a reviewed issue requires approval with organization management permission. Read the exact arguments on screen before choosing **Approve action**. Select **Run next step** again to execute the approved operation. Approval binds to the displayed step and arguments.

If the target is wrong, cancel the workflow and create a corrected one. Cancellation does not undo completed steps. Check [source permissions](/docs/connectors) and [tool access](/docs/mcp) if a step becomes unavailable.
