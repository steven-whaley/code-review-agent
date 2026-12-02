import { defineParentSandbox } from "eve/sandbox";

// Share the root agent's sandbox, where the GitHub channel checks out the repository.
export default defineParentSandbox();
