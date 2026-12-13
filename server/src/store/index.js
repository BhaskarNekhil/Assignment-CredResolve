import { config } from "../config.js";
import * as fileStore from "./fileStore.js";
import * as postgresStore from "./postgresStore.js";
import { initializePostgres } from "../database/initialize.js";

const postgresEnabled = config.databaseMode === "postgres" || Boolean(config.databaseUrl);
const store = postgresEnabled ? postgresStore : fileStore;

export const storageMode = postgresEnabled ? "postgres" : "file";
export let semanticSearchAvailable = false;
export const listCases = (...args) => store.listCases(...args);
export const getCase = (...args) => store.getCase(...args);
export const createCase = (...args) => store.createCase(...args);
export const updateCase = (...args) => store.updateCase(...args);
export const addEvent = (...args) => store.addEvent(...args);
export const listEvents = (...args) => store.listEvents(...args);
export const upsertCaseEmbedding = (...args) => store.upsertCaseEmbedding(...args);
export const searchSimilarCaseEmbeddings = (...args) => store.searchSimilarCaseEmbeddings(...args);

export async function initializeStore() {
  if (postgresEnabled) {
    const result = await initializePostgres();
    semanticSearchAvailable = result.semanticSearchAvailable;
  }
}

