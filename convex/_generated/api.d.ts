/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as aiProcess from "../aiProcess.js";
import type * as aiProviders_mock from "../aiProviders/mock.js";
import type * as auth from "../auth.js";
import type * as benchmarks from "../benchmarks.js";
import type * as books from "../books.js";
import type * as chapters from "../chapters.js";
import type * as cli from "../cli.js";
import type * as collections from "../collections.js";
import type * as definitions from "../definitions.js";
import type * as highlights from "../highlights.js";
import type * as import_ from "../import.js";
import type * as internal_ from "../internal.js";
import type * as library from "../library.js";
import type * as lookup from "../lookup.js";
import type * as processing from "../processing.js";
import type * as reading from "../reading.js";
import type * as repair from "../repair.js";
import type * as review from "../review.js";
import type * as sections from "../sections.js";
import type * as seed from "../seed.js";
import type * as sharedReadings from "../sharedReadings.js";
import type * as stats from "../stats.js";
import type * as sync from "../sync.js";
import type * as userBooks from "../userBooks.js";
import type * as videos from "../videos.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  aiProcess: typeof aiProcess;
  "aiProviders/mock": typeof aiProviders_mock;
  auth: typeof auth;
  benchmarks: typeof benchmarks;
  books: typeof books;
  chapters: typeof chapters;
  cli: typeof cli;
  collections: typeof collections;
  definitions: typeof definitions;
  highlights: typeof highlights;
  import: typeof import_;
  internal: typeof internal_;
  library: typeof library;
  lookup: typeof lookup;
  processing: typeof processing;
  reading: typeof reading;
  repair: typeof repair;
  review: typeof review;
  sections: typeof sections;
  seed: typeof seed;
  sharedReadings: typeof sharedReadings;
  stats: typeof stats;
  sync: typeof sync;
  userBooks: typeof userBooks;
  videos: typeof videos;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
