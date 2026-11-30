import { setDestinations } from "@/lib/destinations-store";
import { TEST_DESTINATIONS } from "./fixtures/destinations";

// every test file starts with the same small, fixed list of destinations
setDestinations(TEST_DESTINATIONS);