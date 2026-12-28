// What this site shares with other agentic sites: its list of checked helper sites, and a
// function that hides private details in a message.
import directory from "../data/helpers.js";
import schemas from "../data/schemas.js";
import { Helpers } from "../js/helpers.js";
import { SharedReads } from "../js/shared-reads.js";

export const registerActions = (actions) => {
  actions.register(SharedReads.findHelpers(new Helpers(directory, schemas), "bridge"));
  actions.register(SharedReads.hidePrivateDetails());
};
