import { setCatalog } from "@/lib/catalog-store";
import { TEST_CATALOG } from "./fixtures/destinations";

// every test file starts with the same small, fixed catalog: a few destinations, home cities and vibes
setCatalog(TEST_CATALOG);