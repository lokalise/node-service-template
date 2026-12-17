# Changelog

## [3.0.0] - 2026-12-16

- Move the service from `apps/service` back to the repository root, undoing the layout change of 2.0.0. Each repository holds one service, so the `apps/` level only left it unclear whether files such as docs belong to the root or to the app. `packages/api-contracts` stays where it is. A service that never took the 2.0.0 move keeps its files in place
- Remove Turborepo. The `build`, `dev`, `start:dev`, `start:dev:watch`, `lint`, `test` and `test:ci` scripts run `build:contracts` first, so they check against the current contracts instead of whatever was last built into `packages/api-contracts/dist`. The root [package.json](package.json) is the service's again, and [biome.jsonc](biome.jsonc) holds the `perf/` ignores and k6 globals
- Remove `nodeLinker: hoisted`, so pnpm uses its default isolated linker and a dependency missing from `package.json` fails to resolve
- The [Dockerfile](Dockerfile) is at the root again: `docker build .`. The release image holds the production `node_modules`, `packages`, the migrations and the contents of `dist` in `/home/node/app`, and starts `server.js` from there. Deployment config that refers to `/home/node/app/apps/service` or `dist/` needs updating
- The release image no longer contains `package.json` or `src/db/drizzle.config.ts`, so a service that runs its migrations inside the container has to replace the 2.x command with `node node_modules/drizzle-kit/bin.cjs migrate --config=./db/drizzle.config.js`, run from `/home/node/app`
- Kept from 2.0.0: `test:ci` starts and stops its own Docker stack, the CI `build` job only runs `test:ci` and `lint`, and the Dockerfile reads the pnpm version from `devEngines.packageManager`

## [2.1.2] - 2026-12-10

- Bump `@lokalise/fastify-extras` to 39, `@lokalise/backend-http-client` to 14, `@lokalise/background-jobs-common` to 19.1, `@lokalise/fastify-api-contracts` to 9, `opinionated-machine` to 15, `@message-queue-toolkit/core`, `sns` and `sqs` to 29, `@message-queue-toolkit/amqp` to 27 and `@message-queue-toolkit/metrics` to 7. None of them depends on `@lokalise/node-core` or `@lokalise/error-utils` any more, so neither is installed. The errors these libraries throw are `InternalError` and `PublicError` from `@lokalise/errors`: match them with `InternalError.isInstance` and `PublicError.isInstance` and read `code`, since node-core's `instanceof` checks no longer match. `amqplib` goes to 2.4.3, as `@message-queue-toolkit/amqp` 27 needs 2.3.1 or later
- fastify-extras 39 removes `bugsnagPlugin` and the `@lokalise/error-utils` re-exports, which the template stopped using in 2.1.0. Its error handler no longer recognizes node-core's `PublicNonRecoverableError`: one thrown from a route is answered with a masked `500` and reported. Throw a `PublicError` from `@lokalise/errors` instead, as [UserNotFoundError.ts](apps/service/src/modules/users/errors/UserNotFoundError.ts) does
- [FakeStoreApiClient.ts](apps/service/src/integrations/FakeStoreApiClient.ts) builds its client with `buildPool(baseUrl, { connections: 1 })` and types it as `HttpDispatcher`. `buildClient` is deprecated since backend-http-client 13.1 and is to be removed in a later major; a pool of one connection behaves the same. `undici` is no longer a direct dependency, since nothing imports it
- [FakeConsumerErrorResolver.ts](apps/service/test/fakes/FakeConsumerErrorResolver.ts) is unchanged: the Message Queue Toolkit now types `processError` with `InternalError` from `@lokalise/errors`, and the inferred return type follows it

## [2.1.1] - 2026-12-04

- Import `Either` from `@lokalise/universal-ts-utils/either` instead of `@lokalise/node-core`, which is deprecated. The type is the same, so `success()` and `failure()` results don't change
- [FakeConsumerErrorResolver.ts](apps/service/test/fakes/FakeConsumerErrorResolver.ts) takes the return type of `processError` from `AmqpConsumerErrorResolver` instead of importing `InternalError` from node-core. The Message Queue Toolkit still types it with node-core's `InternalError`, so it can't use `@lokalise/errors` yet
- Remove `@lokalise/node-core` from [apps/service/package.json](apps/service/package.json). The service no longer imports it. It is still installed, since `@lokalise/backend-http-client`, `@lokalise/background-jobs-common`, `@lokalise/error-utils` and the Message Queue Toolkit depend on it

## [2.1.0] - 2026-12-03

- Take logging, error reporting and tracing from [`@lokalise/observability`](https://www.npmjs.com/package/@lokalise/observability) instead of `@lokalise/node-core`. node-core stays for `Either` and `InternalError`. `@bugsnag/node` and `@opentelemetry/api` are now direct dependencies, since observability has them as optional peers
- Bugsnag is no longer a Fastify plugin. [CommonModule.ts](apps/service/src/infrastructure/CommonModule.ts) registers `errorReporter` as a `BugsnagErrorReporter` when `BUGSNAG_ENABLED` is on and a `NoopErrorReporter` otherwise, and [app.ts](apps/service/src/app.ts) resolves it from the container for the error handler and `unhandledExceptionPlugin`. `bugsnagPlugin` and `reportErrorToBugsnag` are gone. Don't start another Bugsnag client in the same process, or uncaught errors are reported twice
- `transactionObservabilityManager` is an `OpenTelemetryTransactionManager` created in [CommonModule.ts](apps/service/src/infrastructure/CommonModule.ts). `openTelemetryTransactionManagerPlugin` is gone, and the test app no longer passes `openTelemetryTransactionManager` as an external dependency
- Errors are logged under `err`: `logger.error({ err }, 'message')` instead of `resolveGlobalErrorLogObject(err)` or `stdSerializers.err`. The request id goes in `x-request-id` next to it. [serverInternal.ts](apps/service/src/serverInternal.ts) loads the config with `runOrExit` instead of `executeAndHandleGlobalErrors`
- Bump `@lokalise/fastify-extras` to 37.1.0, `@lokalise/background-jobs-common` to 18, `@lokalise/aws-config` to 12, `@lokalise/healthcheck-utils` to 8.0.2, `@message-queue-toolkit/core`, `sns` and `sqs` to 28 and `@message-queue-toolkit/amqp` to 26, the versions built on observability. aws-config 12 marks `AWS_SECRET_ACCESS_KEY` as sensitive, so [environment-variables.md](apps/service/docs/environment-variables.md) is regenerated

## [2.0.4] - 2026-12-01

- Bump `awilix` to 14.0.1 and `opinionated-machine` to 14.0.0. With awilix 14, a disposed container throws on resolve, and `TestContext.destroy()` disposes the container. opinionated-machine 14 gives each test context a new container, so [TestContext.ts](apps/service/test/TestContext.ts) no longer creates one in the constructor: the `AwilixManager` is created in `resolveExternalDependencies(diContainer)`, bound to that test context's container. Services that copied the old `TestContextFactory` must make the same change when they bump awilix
- awilix 14 also changes disposal: `dispose()` waits for all disposers and rejects with an `AggregateError` holding every error, disposers run in reverse order, and nothing new is resolved while the container is being disposed. See the [awilix changelog](https://github.com/jeffijoe/awilix/blob/master/CHANGELOG.md)

## [2.0.3] - 2026-11-20

- Bump `@lokalise/config` to 1.0.3. `APP_PORT` now accepts `0`, so the OS can pick a free port (e.g. in tests); `REDIS_PORT` still requires 1-65535. [environment-variables.md](apps/service/docs/environment-variables.md) is regenerated (`pnpm run docs:generate` in `apps/service`), since `docs:validate` in `lint` fails until it is. 1.0.2 also requires `envase` 2.1.0 or later as a peer dependency; the template already uses 2.1.0

## [2.0.2] - 2026-11-20

- Bump `@lokalise/background-jobs-common` to 17.0.2. Its `redisConfig` is now ioredis `RedisOptions` instead of node-core's `RedisConfig`, so [CommonModule.ts](apps/service/src/infrastructure/CommonModule.ts) passes `config.redis` to the BullMQ queue manager as-is. The `useTls` key added in 1.27.0 no longer typechecks: delete it when you bump the library. TLS still comes from `tls`, so connections are unchanged

## [2.0.1] - 2026-11-13

- Remove the `db:drop-migrations` script from [apps/service/package.json](apps/service/package.json). drizzle-kit 1.0 removed the `drop` command, and the script only printed a deprecation notice. To remove a migration that has not been applied anywhere, delete its directory under [apps/service/src/db/migrations](apps/service/src/db/migrations), as the [README](README.md#drizzle-migrations) says

## [2.0.0] - 2026-11-02

- Move the service into [apps/service](apps/service), next to [packages/api-contracts](packages/api-contracts), following the [Turborepo repository structure](https://turborepo.com/docs/crafting-your-repository/structuring-a-repository). The root now holds only workspace-wide config and tooling; `src`, `test`, `scripts`, `perf`, `docs`, the env files, `docker-compose.yml`, the `Dockerfile` and the TypeScript and Vitest configs moved with the service. Adding another app (a UI, a worker) no longer needs a restructure
- Run tasks through [Turborepo](https://turborepo.com). [turbo.json](turbo.json) makes `build`, `dev`, `lint` and `test:ci` build workspace dependencies first, so `lint` and `tsc` always see the current contracts instead of whatever was last built into `packages/api-contracts/dist`, and caches `build` and `lint`. The root `build`, `dev`, `lint`, `lint:fix` and `test:ci` scripts run `turbo`; `docker:start:dev`, `docker:stop:dev` and `db:apply-migrations` forward to the service. `build:service`, `build:contracts` and `prepublishOnly` are gone, and `start:dev` no longer builds the contracts (use `pnpm run dev` from the root)
- pnpm uses `nodeLinker: hoisted`, as ragnarok and polyglot do. With the isolated linker, the production-only install in the Dockerfile drops `packages/api-contracts`'s link to its `@lokalise/api-contracts` peer, and the service fails to start. The `db:*` and `test:migrate` scripts call drizzle-kit from the root `node_modules`
- The service's dependencies moved to [apps/service/package.json](apps/service/package.json) (`@node-service-template/service`). The root `package.json` is private and only keeps Biome and Turborepo
- [apps/service/biome.jsonc](apps/service/biome.jsonc) extends the root config and holds the service-specific `perf/` ignores and k6 globals. The root `lint` checks the root JSON files and then runs `turbo run lint`
- The [Dockerfile](apps/service/Dockerfile) uses `turbo prune --docker`: the install layer only sees the service's and its workspace dependencies' manifests, and the release image keeps the pruned workspace with production dependencies, starting from `apps/service`. Build it from the repository root: `docker build -f apps/service/Dockerfile .`. pnpm is installed at the version in `devEngines.packageManager` instead of a separate `PNPM_VERSION` build arg
- The service's `test:ci` starts its Docker stack and applies test migrations in `pretest:ci`, and stops the stack in `posttest:ci`, so `pnpm run test:ci` at the root needs nothing started beforehand. The root runs it with `--concurrency=1`, so apps with their own stacks don't fight over ports
- The CI `build` job only installs and runs `pnpm run test:ci` and `pnpm run lint`; the separate Docker, build and migration steps are gone. The Docker healthcheck workflow watches the new paths, and Dependabot also updates `apps/*`

## [1.28.0] - 2026-10-28

- [AbstractSnsSqsConsumer](src/infrastructure/AbstractSnsSqsConsumer.ts) no longer creates its topic, queue and subscription: it only locates them (`locatorConfig`), and the service fails to start when one is missing. The subscription filter policy is the one attribute it still writes (a locate-only `subscriptionConfig` managing `FilterPolicy` and `FilterPolicyScope`), derived from the handlers' message types. Services declare the resources in Terraform (`infra/<env>/sns-sqs.tf`, `tf-mod-aws-sns-sqs`) and seed local and PR environments through `lokalise/dev-localstack`, see [SNS/SQS resources](README.md#snssqs-resources)
- Seed fauxqs in `eu-central-1` (`AWS_REGION`), both the test one ([test/FauxqsHelper.ts](test/FauxqsHelper.ts)) and the [docker-compose.yml](docker-compose.yml) one. They seeded `us-east-1`, so the service never found the seeded resources and created its own
- [UserEventConsumer.spec.ts](src/modules/users/consumers/UserEventConsumer.spec.ts) checks that the consumer sets the filter policy on the seeded subscription and fails instead of creating a missing topic

## [1.27.0] - 2026-10-27

- Build the `app`, `redis` and `scheduler` config sections from [`@lokalise/config`](https://www.npmjs.com/package/@lokalise/config) (`createAppConfigSchema()`, `createRedisConfigSchema()` and `createRedisConfigSchema({ prefix: 'SCHEDULER' })`) instead of defining the env vars in [config.ts](src/infrastructure/config.ts). `JWT_PUBLIC_KEY` stays service-specific and is added next to the shared app schema
- `config.redis` and `config.scheduler` are now ioredis `RedisOptions`: `REDIS_USE_TLS` is parsed into `tls: {}` or `undefined`, so the Redis clients in [CommonModule.ts](src/infrastructure/CommonModule.ts) pass the config to `new Redis()` instead of copying it field by field
- `REDIS_PORT` defaults to `6379` and `REDIS_KEY_PREFIX` is optional (the same for `SCHEDULER_`), `REDIS_HOST` can't be empty, `REDIS_PASSWORD` is redacted from validation errors and `REDIS_DB` is new
- BullMQ connections now honour `REDIS_USE_TLS`. `@lokalise/background-jobs-common` still takes node-core's `RedisConfig`, so its `redisConfig` gets `useTls` derived from `tls`, but the library hands the whole object to ioredis, which ignored `useTls`. Before this change BullMQ connected without TLS whatever `REDIS_USE_TLS` said; it now gets `tls: {}` like the other clients

## [1.26.0] - 2026-10-14

- Replace `.env.default` + `copy:config` with one env file per mode, following the [Vite convention](https://vite.dev/guide/env-and-mode#env-files): [.env.development](.env.development) and [.env.test](.env.test), each with an optional, gitignored `.local` file on top (`.env.development.local`, `.env.test.local`). `.env.default` was used as the test config (via `copy:config` into `.env`) and as the starting point for local setup, and it wasn't a real default for either: a variable missing from `.env` never fell back to it, and production never read it. There is no `.env` or `.env.local` anymore, since Vite loads those in every mode, tests included
- Start, db and script commands load `.env.development` and then `.env.development.local` (`--env-file=.env.development --env-file-if-exists=.env.development.local`), so the service runs without a personal file, and a new variable in `.env.development` reaches everyone on pull
- Tests load `.env.test.local` (if present) and `.env.test`, and never read the development files. A local file with real API keys can no longer make tests call real services. [test/envSetupHook.ts](test/envSetupHook.ts) no longer patches `DATABASE_URL`/`AWS_ENDPOINT` in code. `test:migrate` loads the same files, the Docker healthcheck test layers `.env.docker-test` over `.env.test` only, and `test:ci` no longer runs `copy:config`
- `.gitignore` ignores `*.local` instead of only `.env.local`
- Remove `copy:config` and `cpy-cli`. `db:*` scripts run `drizzle-kit` through `node` with the env files preloaded
- Entries that repeated a schema default (`APP_PORT`, `OTEL_CONSOLE_SPANS_ENABLED`, `AMPLITUDE_ENABLED`) and entries nothing reads (`OPEN_TELEMETRY_*`, `PASSWORD_SALT`, `AWS_SNS_ENDPOINT`, `AWS_SQS_ENDPOINT`) are removed. Empty secret placeholders are commented out, since secrets go in `.env.development.local`
- The job schedule variables (`DELETE_OLD_USERS_JOB_PERIOD_IN_SECS`, `PROCESS_LOGS_FILES_JOB_PERIOD_IN_SECS`, `SEND_EMAILS_JOB_CRON`) get schema defaults (`60000`, `6000`, `0 * * * *`) and are removed from both env files
- `APP_BIND_ADDRESS` defaults to `0.0.0.0` and `LOG_LEVEL` to `info`, and both are removed from the env files. `APP_VERSION` and `GIT_COMMIT_SHA` lose their `VERSION_NOT_SET`/`COMMIT_SHA_NOT_SET` defaults and are now required, so a deployment without them fails to start instead of reporting a placeholder. The [Dockerfile](Dockerfile) sets both from build args, which default to empty, so an image built without `--build-arg APP_VERSION=… --build-arg GIT_COMMIT_SHA=…` won't start. `.env.development` sets both to `local`
- Enable `emptyStringAsUndefined` in `getConfig()` ([`envase`](https://www.npmjs.com/package/envase) 2): an empty envvar counts as unset, so the schema default applies instead of an empty string (or a validation error for URLs, enums and numbers)
- See [Environment files](README.md#environment-files) and the [migration guide](docs/migrating-from-env-default.md) for other services

## [1.25.0] - 2026-10-14

- Update the Lokalise libraries to their latest majors: `@lokalise/api-contracts` 8 → 9 (root and the `@node-service-template/api-contracts` workspace package), `@lokalise/aws-config` 9 → 10, `@lokalise/backend-http-client` 12 → 13, `@lokalise/fastify-api-contracts` 7 → 8, `@lokalise/fastify-extras` 35 → 36 and, on the dev side, `@lokalise/universal-testing-utils` 4 → 5. No source changes were needed: the app type-checks and builds against all of them unmodified
- Also bump the majors `envase` 1 → 2 (`docs:validate` still passes against [docs/environment-variables.md](docs/environment-variables.md) unchanged), `layered-loader` 16 → 17, `opinionated-machine` 12 → 13 and `redis-semaphore` 5 → 6. `redis-semaphore` 6 has no public API changes (it ships as pure ESM and requires Node `>=22.12.0`), but `@lokalise/background-jobs-common` and `@lokalise/healthcheck-utils` still depend on `^5.8.0`, so both `5.8.0` and `6.0.0` are in the tree until they move to `^6`
- Bump `vitest`/`@vitest/coverage-v8` 4 → 5. None of the v5 breaking changes affect the suite: it uses no `sequential` options, `vi.mock`/`vi.hoisted`, `expect.poll`, un-awaited `.resolves`/`.rejects` or deep `vitest/*` imports, and mocks are now cleared before each test by default
- Rely on the Vitest globals (`globals: true`) instead of importing `describe`/`it`/`expect`/hooks/`vi` from `'vitest'` in every spec, and switch [src/infrastructure/config.spec.ts](src/infrastructure/config.spec.ts) from `test()` to `it()`, since `test` is not among the globals allowed by `@lokalise/biome-config`
- Clean up `coverage.exclude` in [vitest.config.mts](vitest.config.mts): drop the five entries pointing at files that no longer exist (`logger.ts`, `errors/publicErrors.ts`, `errors/internalErrors.ts`, `schemas/commonTypes.ts`, `otel.ts`) and the `*.spec.ts`/`*.test.ts` patterns, which Vitest always adds from `test.include`, and widen `src/db/*` to `src/db/**` so the drizzle schema files under `src/db/schema` are excluded too
- Bump the minor/patch-level dependencies: `@aws-sdk/*` to `3.1150.0`, `fastify` to `5.12.7`, `@fastify/auth` to `5.1.2`, `@fastify/awilix` to `8.3.1`, `@fastify/cors` to `11.3.1`, `@fastify/helmet` to `13.1.2`, `@fastify/jwt` to `10.2.4`, `@fastify/otel` to `0.21.2`, `@fastify/schedule` to `7.0.1`, `@fastify/swagger` to `9.9.2`, `fastify-plugin` to `6.0.1`, `@lokalise/node-core` to `14.11.0`, `@lokalise/universal-ts-utils` to `4.12.0`, `@message-queue-toolkit/sns`/`sqs` to `27.2.0`, `bullmq` to `6.3.14`, `pino` to `10.4.0`, `pino-pretty` to `13.2.0`, `zod` to `4.6.7` (root and the api-contracts package), and on the dev side `@opentelemetry/sdk-trace-base` to `2.12.0`, `@readme/openapi-parser` to `9.1.0`, `@types/node` to `26.6.5`, `fast-jwt` to `6.3.4` and `fauxqs` to `2.12.2`
- The `@opentelemetry/*` 0.x packages (`auto-instrumentations-node` 0.80 → 0.81, `exporter-trace-otlp-grpc`/`instrumentation` 0.222 → 0.223) are left for a separate change, since a 0.x minor can break

## [1.24.0] - 2026-09-26

- Add continuous profiling with [`@lokalise/pyroscope-profiling`](https://www.npmjs.com/package/@lokalise/pyroscope-profiling): [src/serverInternal.ts](src/serverInternal.ts) starts the profiler before the app is built, so startup is profiled too, and [src/app.ts](src/app.ts) registers `pyroscopeProfilingPlugin` with `start: false`, which labels each request's samples with its route (`span_name`) and flushes the last profile window on close. Configured through the `PYROSCOPE_*` variables the library reads itself (`PYROSCOPE_ENABLED`, `PYROSCOPE_APPLICATION_NAME`, `PYROSCOPE_SERVER_ADDRESS` and the auth variables, see [.env.default](.env.default)), so a blank or bad value never stops the service from starting. Off by default and never on under `NODE_ENV=test`. In development the graceful-shutdown plugin is also registered while profiling, so SIGTERM still closes the app and flushes the last window
- Add a local load-testing stack under [perf/](perf), ported from the one `backend-translation-storage` uses in autopilot and built on [`@lokalise/load-testing-utils`](https://www.npmjs.com/package/@lokalise/load-testing-utils): a runner (`node --run perf:run`, `perf:run:smoke`, `perf:up`, `perf:k6`, `perf:down`) that brings up Postgres, Redis, RabbitMQ and fauxqs on non-default loopback ports, migrates, starts the service as a host process, runs k6 journeys against the user API (`get-user`, `get-users-by-ids`, `user-lifecycle`) with per-journey p95 budgets, and appends CPU, memory, event-loop lag and Postgres statement counts (from a `pg_stat_statements` probe) to the k6 report, with the seeding of test users kept outside the measured window. `--profiling` adds a Pyroscope container and profiles the run; `node --run perf:analyze` reads the result with `pyroscope-analyze`, restarting Pyroscope first if the run took it down. See [perf/README.md](perf/README.md)
- The runner generates its own RSA key pair into `perf/.auth/` (gitignored) and signs the JWT k6 authenticates with, so a load run does not depend on `scripts/keys/`

## [1.23.0] - 2026-09-23

- Bump [`@lokalise/fastify-extras`](https://www.npmjs.com/package/@lokalise/fastify-extras) from `^34.0.1` to `^35.0.0` and register `apiVisibilityPlugin` in [src/app.ts](src/app.ts): a public caller (audience read from a gateway-stamped header, fail-closed) gets internal-only response fields stripped and a `404` on `internal` routes. Adds a demo `password` field to `USER_SCHEMA` marked `.meta({ visibility: 'internal' })`, so it is served internally but never leaks on the public API
- Refactor `@node-service-template/api-contracts` to one folder per module and one file per contract (method-prefixed, e.g. [post-create-user.ts](packages/api-contracts/src/api/contracts/users/post-create-user.ts)); request/response/params schemas stay private and only the inferred `…RequestBody` / `…ResponseBody` / `…RequestParams` types are exported.
- Document the public API surface: `.describe()` on every schema property, `summary` + `description` + `tags` on every contract, a shared `OpenApiTags` catalog, and `z.globalRegistry.add(USER_SCHEMA, { id: 'User' })` so the user renders as a named `#/components/schemas/User`. Wire `createJsonSchemaTransformObject` and `openapi.tags` into `apiDocumentationPlugin` so components and tag descriptions reach the generated spec

## [1.22.0] - 2026-09-11

- Migrate the OpenAPI documentation setup in [src/app.ts](src/app.ts) to the new `apiDocumentationPlugin` from [`@lokalise/fastify-extras`](https://www.npmjs.com/package/@lokalise/fastify-extras), replacing the hand-rolled `@fastify/swagger` registration and the separate `@scalar/fastify-api-reference` scope with a single `app.register(apiDocumentationPlugin, ...)`. The `openapi` document (OpenAPI `3.1.0`, `bearerAuth` security scheme, `servers`) and the `draft-2020-12` `createJsonSchemaTransform` are passed through unchanged; the plugin's `DEFAULT_HIDDEN_ROUTES` replace the manual `skipList` that hid the documentation and infrastructure routes from the spec
- Relax the Content-Security-Policy for the documentation routes through the plugin's `hooks.onRequest` instead of an encapsulated second Helmet registration: the hook calls `reply.helmet()` (decorated by `@fastify/helmet`) with the doc-only policy, which merges over the global Helmet configuration and so keeps its default directives while allowing Scalar's inline bootstrap `<script>` (`script-src 'unsafe-inline'`, `worker-src blob:`) — CSP is still disabled entirely in local development and left untouched on every non-documentation route. Supersedes the encapsulated-scope workaround from `1.16.3`/`1.17.0`
- Serve an internal API reference at `/documentation/internal` outside production via `exposeInternalDocumentation: !nodeEnv.isProduction`. It lists the endpoints hidden from the public document (those with `schema.hide: true`, e.g. the internal `POST /internal/users/get-by-ids`) and carries no authentication of its own, so it is never registered in production. Its routes (`/documentation/internal`, `/documentation/internal/`, `/documentation/internal/openapi.json`, `/documentation/internal/js/scalar.js`) are added to the `jwtTokenPlugin` `skipList` so the reference loads without a JWT, mirroring the existing public entries; the entries are inert in production, where the routes do not exist
- Bump [`@lokalise/fastify-extras`](https://www.npmjs.com/package/@lokalise/fastify-extras) from `^33.0.0` to `^34.0.1`, the release line that ships `apiDocumentationPlugin`
- Drop `@scalar/fastify-api-reference` as a direct dependency: it is a runtime dependency of `@lokalise/fastify-extras`, which now owns the Scalar registration, and nothing in the service imports it directly anymore. `@fastify/swagger` stays as a direct dependency because `@lokalise/fastify-extras` declares it as a peer dependency (`>=9.5.1`)

## [1.21.0] - 2026-09-02

- Model errors with [`@lokalise/errors`](https://www.npmjs.com/package/@lokalise/errors) `2.0.0` instead of the `@lokalise/node-core` error classes. `UserService.getUser` now throws `UserNotFoundError` from [src/modules/users/errors/UserNotFoundError.ts](src/modules/users/errors/UserNotFoundError.ts), a `PublicError` bound to the `USER_NOT_FOUND` definition, so the response carries `code: 'USER_NOT_FOUND'` (plus the deprecated `errorCode` alias) and typed `details: { id }` in place of node-core's generic `ENTITY_NOT_FOUND`
- Declare public error definitions in the `@node-service-template/api-contracts` workspace package ([packages/api-contracts/src/userErrors.ts](packages/api-contracts/src/userErrors.ts)) and reference them from `getUserContract` via `mergeErrorSchemasByStatusCode()`, so the `404` payload is part of the contract and of the generated OpenAPI spec. `@lokalise/errors` becomes a peer dependency of the contracts package
- Add an `Error handling` section to [README.md](README.md) describing the layout, plus unit tests for the resolvers and an e2e test for the `404` response

## [1.20.0] - 2026-08-31

- Migrate to zod 4.5 (`4.4.3` → `4.5.4`, root and the `@node-service-template/api-contracts` workspace package, whose `zod` peer range moves to `^4.5.4`) and put every runtime-parsed schema on the new ahead-of-time compiler via `z.compile()`: the API contract schemas in [packages/api-contracts/src/userSchemas.ts](packages/api-contracts/src/userSchemas.ts), the AMQP/SNS message schemas, the `UserImportJob` payload, the `FakeStoreApiClient` request/response schemas and the drizzle-derived row schemas in [src/db/schema](src/db/schema). `z.compile()` is typed as `<T>(schema: T) => T` and the returned clone keeps its `_zod.parent` link, so inference, `instanceof` checks and registry metadata written by `.describe()` all survive: the generated `openApiSpec.yaml` is byte-identical before and after the change
- Add [src/infrastructure/messageSchemas.ts](src/infrastructure/messageSchemas.ts) with `withCompiledSchemas()`, which swaps the `consumerSchema`/`publisherSchema` of an `enrichMessageSchemaWithBase()` result for their compiled equivalents while keeping the definition assignable to `AmqpAwareEventDefinition`/`SnsAwareEventDefinition`
- Use explicit `z.compile()` calls rather than the global `import 'zod/compile'` side-effect import, so compilation does not depend on module evaluation order and behaves the same under vitest as it does under `src/server.ts`. Schemas parsed once per process stay uncompiled: the environment config (built by `envase` from `envvar()` descriptors) and the CLI argument schemas in `scripts/`, where compiling costs more than the single parse saves. A new `Schema validation` section in [README.md](README.md) documents both rules along with the "compile the final schema, never derive from a compiled one" constraint
- No upstream package needed a new release for zod 4.5: `@lokalise/api-contracts`, `@lokalise/fastify-api-contracts`, `@lokalise/node-core`, `@message-queue-toolkit/core`, `@message-queue-toolkit/schemas`, `fastify-type-provider-zod`, `opinionated-machine` and `drizzle-orm` all declare open-ended `zod` peer ranges that already admit `4.5.x`, and `pnpm peers check` reports no issues
- Bump pnpm from `11.23.0` to `11.25.0` across `devEngines.packageManager`, the `PNPM_VERSION` build arg in [Dockerfile](Dockerfile) and the install instructions in [README.md](README.md)
- Update every other direct dependency to its latest release, including the major bumps `opinionated-machine` 9 → 10 and `@readme/openapi-parser` 7 → 8, neither of which required source changes. Also `@aws-sdk/*` to `3.1121.0`, `@lokalise/backend-http-client` to `12.2.0`, `@lokalise/fastify-api-contracts` to `7.0.1`, `@lokalise/fastify-extras` to `31.6.0`, `@lokalise/healthcheck-utils` to `6.1.0`, `@lokalise/opentelemetry-fastify-bootstrap` to `4.1.1`, `@scalar/fastify-api-reference` to `1.67.0`, `bullmq` to `6.3.2`, and on the dev side `@biomejs/biome` (plus the `@biomejs/cli-*` optional deps) to `2.5.11`, `@types/node` to `26.4.0` and `fauxqs` to `2.12.0`
- Regenerate the lockfile from scratch rather than patching it in place, so transitive dependencies resolve to the newest version their ranges allow: `dd-trace` `6.12.0` → `6.13.0`, `protobufjs` `7.6.5` → `7.6.6`, `msgpackr` `2.0.5` → `2.1.0`, `qs` `6.15.3` → `6.16.0`, `rolldown` `1.2.5` → `1.2.6`, `systeminformation` `5.33.1` → `5.33.6`, `tldts` `7.4.10` → `7.4.11`, `ip-address` `10.5.0` → `10.7.0`, `js-yaml` `4.3.1`/`5.3.0` → `4.3.2`/`5.4.1`, plus latest patches for `fastq`, `p-map`, `picomatch` and `tdigest`, with `detect-libc` and `leven` dropping out of the tree entirely
- `prom-client` stays at `15.1.3` even though npm now marks it deprecated in favour of `@prometheus-io/client`: `fastify-metrics` still depends on `prom-client`, so the rename has to happen upstream first

## [1.19.0] - 2026-08-24

- Update every direct dependency to its latest release, including the major bumps `bullmq` 5 → 6, `ioredis` 5 → 6 (the pnpm `overrides` pin moves from `5.11.1` to `6.0.0` in lockstep), `layered-loader` 14 → 16, `@lokalise/background-jobs-common` 14 → 15, `@lokalise/opentelemetry-fastify-bootstrap` 3 → 4, `@fastify/schedule` 6 → 7, `@message-queue-toolkit/core`/`sns`/`sqs` 26 → 27, `@message-queue-toolkit/amqp` 24 → 25, `@message-queue-toolkit/metrics` 4 → 5 and `@message-queue-toolkit/schemas` 7 → 8. No source changes were needed: the app type-checks and builds against all of them unmodified
- Also bump the minor/patch-level dependencies: `@aws-sdk/*` to `3.1116.0`, `fastify` to `5.12.1`, `@lokalise/fastify-extras` to `31.5.0`, `@lokalise/node-core` to `14.9.1`, `@lokalise/healthcheck-utils` to `6.0.1`, `@scalar/fastify-api-reference` to `1.66.1`, `@fastify/auth` to `5.1.0`, `@fastify/awilix` to `8.2.1`, `@fastify/helmet` to `13.1.1`, `@fastify/jwt` to `10.2.2`, `undici` to `8.10.0`, `@opentelemetry/auto-instrumentations-node` to `0.79.0`, `@opentelemetry/exporter-trace-otlp-grpc` to `0.221.0`, and on the dev side `@biomejs/biome` (plus the `@biomejs/cli-*` optional deps) to `2.5.10`, `vitest`/`@vitest/coverage-v8` to `4.1.11`, `@types/node` to `26.2.0`, `fast-jwt` to `6.3.2`, `fauxqs` to `2.9.2`, `mockttp` to `4.6.1` and the `@esbuild/*` optional deps to `0.28.2`
- Pick up `@lokalise/background-jobs-common` `15.2.0` and `@lokalise/fastify-extras` `31.5.0`, which widen their peer ranges to `bullmq: ^5.x || ^6.0.0` and `ioredis: ^5.x || ^6.0.0`, so the BullMQ 6 bump leaves no unmet peer dependencies (`pnpm peers check` is clean). Fixing this upstream rather than pinning BullMQ back to 5 matters because `bullmq@5` declares `ioredis` as a direct dependency rather than a peer, so a downgrade would install a second `ioredis@5` alongside the overridden `ioredis@6`
- Refresh transitive dependencies as well: the lockfile was regenerated from scratch rather than patched in place, so every indirect dependency resolves to the newest version its range allows and the tree contains no duplicated packages left over from an incremental update
- Reformat the table-driven test case in [scripts/utils/cliCommandWrapper.spec.ts](scripts/utils/cliCommandWrapper.spec.ts) as required by Biome 2.5.10, which now breaks the `describe.each(...)(title, fn)` call arguments onto their own lines instead of hugging the trailing arrow function

## [1.18.0] - 2026-08-24

- Bump the Docker base image from `node:24.17.0-trixie-slim` to `node:26.7.0-trixie-slim` (Node 26 is already covered by the CI matrix; `devEngines.runtime` stays at `node >=24.16.0` so Node 24 remains supported for local development)
- Stop using corepack to provide pnpm in the image: the base stage now installs pnpm directly from npm at a version pinned by the `PNPM_VERSION` build arg (kept in sync with `package.json#devEngines.packageManager`), so the image ships exactly one explicit pnpm version and no longer depends on corepack, which is no longer bundled with Node
- Bump pnpm from `11.22.0` to `11.23.0` (`devEngines.packageManager` plus the `@pnpm/exe` / `pnpm` package-manager dependencies in the lockfile)
- Update the pnpm install instructions in [README.md](README.md) to install pnpm directly instead of enabling Corepack, and point at `devEngines.packageManager` instead of the long-removed `packageManager` field
- CI: widen the Node matrix entry `24.17` to `24.x` and declare a workflow-level `permissions: contents: read` default, so the `build` job no longer inherits the repository/organization `GITHUB_TOKEN` defaults (the `automerge` job keeps its own `pull-requests: write` / `contents: write` block)

## [1.17.0] - 2026-08-21

- Migrate all API contracts from the deprecated `buildRestContract` builder to `defineApiContract` (`@lokalise/api-contracts@8`), replacing `successResponseBodySchema`/`isEmptyResponseExpected` with `responsesByStatusCode` (using `noBodyResponse()` for `204`s) and adding the now-mandatory `summary` and `visibility` fields to every contract
- Migrate the contract consumers to the `ApiContract`-based API accordingly: `UserController` now extends `AbstractApiController` and builds routes with `buildApiRoute` (handlers return `{ status, body }`) registered via `asApiControllerClass`; `FakeStoreApiClient` uses `sendByApiContract`; and the specs use `injectByApiContract`/`describeApiContract` and `ApiContractMockttpHelper`
- Add an internal-only, service-to-service batch lookup endpoint `POST /internal/users/get-by-ids` (`postGetUsersByIdsContract`, `visibility: 'internal'`) that resolves multiple users by their IDs in a single call, reusing `UserService.getUsers`; excluded from the generated OpenAPI docs while still served by the app
- Adopt the visibility-mandatory contract stack: `@lokalise/api-contracts@^8.0.0` (root and the `@node-service-template/api-contracts` workspace package), `@lokalise/fastify-api-contracts@^7.0.0`, `opinionated-machine@^9.0.0`, `@lokalise/backend-http-client@^12.0.1` and `@lokalise/universal-testing-utils@^4.1.1`; exclude `@lokalise/*`, `@message-queue-toolkit/*` and `opinionated-machine` from the pnpm `minimumReleaseAge` quarantine so freshly released Lokalise packages install immediately, and pin the pnpm `devEngines` version exactly (`11.9.0` instead of `>=11.9.0`)
- Fix the Scalar API reference at `/documentation/` in local development: the encapsulated Helmet scope now disables CSP entirely when `nodeEnv.isDevelopment` (the `'self'`-based relaxed CSP still blocked the dev setup), keeping the relaxed-but-strict CSP for deployed environments

## [1.16.3] - 2026-08-19

- Fix the Scalar API reference at `/documentation/` still rendering a blank page in deployed environments: Helmet's default CSP (`script-src 'self'`, no `'unsafe-inline'`) blocked Scalar's inline bootstrap `<script>`, so the JS bundle loaded but never initialized. Register Scalar in an encapsulated Fastify scope with its own Helmet that relaxes `script-src`/`worker-src` only for the `/documentation` routes, keeping the strict CSP on every other route

## [1.16.2] - 2026-08-19

- Fix the Scalar API reference at `/documentation/` rendering a blank page in the browser: the `jwtTokenPlugin` `skipList` in `src/app.ts` exempted the non-existent path `/documentation/js/scalar.ts` instead of the actual served asset `/documentation/js/scalar.js`, so the UI's JS bundle was gated behind JWT auth and returned `401`, leaving the Scalar SPA unable to mount

## [1.16.1] - 2026-07-31

- Fix `scripts/utils/cliCommandWrapper.ts`: `unwrapSchemaIfNeeded` now also unwraps `ZodDefault` (recursively), so a boolean CLI flag declared as `z.boolean().default(false)` is registered as a boolean flag by `parseArgs` instead of a string option — previously `--flag` declared with a default was silently ignored. Only `ZodOptional`/`ZodNullable` were unwrapped before
- Add spec coverage for `z.boolean().default(false)` (present → `true`, absent → `false`) in `scripts/utils/cliCommandWrapper.spec.ts`

## [1.16.0] - 2026-07-17

- Support zod schemas with `.transform()`/`.pipe()` in `scripts/utils/cliCommandWrapper.ts`: `deriveParseArgsOptions` now resolves the flag-defining `ZodObject` through the input side of a `ZodPipe` (new `resolveInputObjectSchema` helper), so a CLI script can declare flat flags and transform them into a nested, schema-validated args object in a single `argsSchema` — command handlers receive the transformed output while `parseArgs` options (including repeatable/`multiple` flags) are still derived from the flat input shape
- Add spec coverage for transformed and piped args schemas in `scripts/utils/cliCommandWrapper.spec.ts`

## [1.15.0] - 2026-07-01

- Replace the `engines` + `packageManager` fields in `package.json` with a `devEngines` block that pins both the `runtime` (`node >=24.16.0`) and `packageManager` (`pnpm 11.9.0`) with `onFail: "error"`, so a mismatched Node or pnpm version now hard-fails locally instead of warning
- Bump pnpm from `11.8.0` to `11.9.0` (the lockfile now tracks the `@pnpm/exe` / `pnpm` package-manager dependencies)
- Mark the `@datadog/*` native packages (`native-appsec`, `native-iast-taint-tracking`, `native-metrics`, `pprof`), `dd-trace`, and `esbuild` as `allowBuilds: false` in `pnpm-workspace.yaml` to keep their install-time build scripts from running

## [1.14.0] - 2026-06-29

- Add an app-scoped `AbortController` to the cradle (`src/infrastructure/CommonModule.ts`) and abort it from the `gracefulShutdown` handler in `src/app.ts` so any consumer wired to `appAbortController.signal` can short-circuit in-flight work on SIGTERM/SIGINT
- Expose that signal via `lifecycle.signal` in `scripts/utils/cliCommandWrapper.ts`; the wrapper now also registers its own `gracefulShutdown` handler that awaits the command's completion before resolving, so the plugin no longer calls `app.close()` while a CLI command is still mid-iteration (commands can poll `lifecycle.signal.aborted` and/or pass the signal directly to AbortSignal-aware APIs like `node:timers/promises`, `undici`/`fetch`, or the ES client)
- Add `scripts/dummy/lifecycle-loop.ts` — a long-running fixture used by the new integration test below
- Add `scripts/utils/cliCommandWrapper.integration.spec.ts` — spawns the lifecycle-loop fixture as a child process under `NODE_ENV=production` so `fastify-graceful-shutdown` is registered, sends SIGTERM, and asserts the abort propagated through `lifecycle.signal`, the loop exited cleanly, and the process returned exit code 0

## [1.13.0] - 2026-05-27

- Drop `drizzle-zod` dependency and switch to the built-in `drizzle-orm/zod`, eliminating a separate package from the dependency tree

## [1.12.1] - 2026-05-26

- Bump `@lokalise/opentelemetry-fastify-bootstrap` from `^2.2.0` to `^3.0.0`; v3 is a peer-dependency-only major (it now requires `@fastify/otel 0.18.1`, `@opentelemetry/auto-instrumentations-node ^0.76.0`, `@opentelemetry/sdk-node`/`exporter-trace-otlp-grpc ^0.218.0`, `@opentelemetry/sdk-trace-base ^2.7.1` — all already pinned here), with no public API changes to `initOpenTelemetry`/`gracefulOtelShutdown`

## [1.12.0] - 2026-05-26

- Bump all `package.json` dependencies to latest allowed by pnpm's `minimum-release-age` filter; notable major bumps: `amqplib` 1 → 2, `awilix-manager` 6 → 7, `toad-scheduler` 3 → 4, `@lokalise/backend-http-client` 10 → 11, `@lokalise/fastify-extras` 30 → 31, plus the OTel ecosystem (`@fastify/otel` 0.17.1 → 0.18.1, `@opentelemetry/exporter-trace-otlp-grpc` 0.210.0 → 0.218.0)
- Port `src/integrations/commonRetryConfig.ts` to the reshaped retry API in `@lokalise/backend-http-client@11` (`maxAttempts`/`delayResolver` → `maxRetries`/inline `delay` callback)
- Add `OTEL_CONSOLE_SPANS_ENABLED` env var to print OTel spans to stdout for local debugging; forced off in `src/server.ts` when `NODE_ENV=production` so span payloads never leak to stdout in deployed environments
- Add `src/infrastructure/openTelemetryBootstrap.spec.ts` — integration test that boots the real `getApp()` with an `InMemorySpanExporter` wired through `initOpenTelemetry`'s `spanProcessors` option, asserts the top-level `@fastify/otel` `request` span is emitted with the expected `http.*` attributes (uses `vi.waitFor` to avoid timing flakiness)
- Add `src/integrations/commonRetryConfig.spec.ts` covering the inline `delay` function
- Add `@opentelemetry/sdk-trace-base` as a devDependency (for `InMemorySpanExporter` / `SimpleSpanProcessor`)
- Mark `protobufjs` as `allowBuilds: false` in `pnpm-workspace.yaml` (matches the existing `msw` opt-out pattern) for the new transitive build script
- Align `packages/api-contracts/package.json` peerDependencies with devDependencies (`@lokalise/api-contracts ^6.11.0`, `zod ^4.4.3`)

## [1.11.0] - 2026-05-24

- Bump minimum Node.js to `>=24.16.0` and Docker base image to `node:24.16.0-trixie-slim` to pick up native `crypto.randomUUIDv7` (Node 24.16+)
- Replace `generateUuid7` from `@lokalise/id-utils` with native `crypto.randomUUIDv7` in `src/db/schema/{user,post}.ts` and the affected specs; replace `generateMonotonicUuid` with `randomUUIDv7` for the per-invocation CLI request id in `scripts/utils/cliCommandWrapper.ts`
- Drop `@lokalise/id-utils` as a direct dependency (still pulled transitively via `@lokalise/background-jobs-common`)
- Add `src/types/node-crypto.d.ts` ambient declaration for `crypto.randomUUIDv7` until `@types/node` ships the typing; bump `@types/node` to `^25.9.1`
- Bump `packageManager` from `pnpm@10.18.2` to `pnpm@11.2.2`; pnpm 11 auto-added an `allowBuilds:` entry for `msw` in `pnpm-workspace.yaml` that needs an explicit `true`/`false`
- Refresh `README.md` to state `node >= 24` (was stale `node >= 22`)

## [1.10.0] - 2026-04-28

- Upgrade OpenAPI spec to 3.1.0 and set `zodToJsonConfig.target` to `draft-2020-12` in `createJsonSchemaTransform`; fixes nullable objects and arrays being incorrectly described in Scalar API reference docs

## [1.9.0] - 2026-04-23

- Add a dedicated Biome config for workspace packages: root `biome.jsonc` is now `root: true` and excludes `packages`; new `packages/biome.jsonc` is an independent root extending `biome-base`, `biome-esm`, and `biome-package`
- Add `lint`/`lint:fix` scripts to `packages/api-contracts` (`biome check && tsc`) and chain them from the root `lint`/`lint:fix` via `pnpm --filter "./packages/*"` so workspace packages are linted and type-checked in CI alongside the service

## [1.8.0] - 2026-04-23

- Make graceful shutdown timeout configurable via `GRACEFUL_SHUTDOWN_TIMEOUT_MS` env var (default: `10000`,  maximum `30000`; values above the maximum fail validation at startup), replacing the hardcoded constant in `app.ts`

## [1.7.0] - 2026-04-21

- Migrate package manager from npm to pnpm (lockfile, CI, Dockerfile, dependabot config, README, CODEOWNERS updated); `package-lock.json` replaced by `pnpm-lock.yaml`
- Introduce pnpm workspace with `@node-service-template/api-contracts` package under `packages/api-contracts/` (extracted user API contracts and schemas; consumed by the service via `workspace:*`)
- Add `build:contracts` script and run it before `start:dev`/`start:dev:watch` so the contracts package's `dist/` is available at runtime
- Add `@opentelemetry/instrumentation` as an explicit dependency so the `--import=@opentelemetry/instrumentation/hook.mjs` runtime hook resolves under pnpm's strict isolation
- Add `@lokalise/zod-extras` as a direct service dependency to satisfy the api-contracts package's peer dependency when running `pnpm install --prod` in the Docker production-deps stage
- Point the api-contracts package's runtime `exports` at `./dist/index.js` (types remain on `./src/index.ts` for the workspace so type-checking needs no prior build; `publishConfig` narrows types to `dist` on publish)

## [1.6.0] - 2026-04-20

- Migrate AWS config to `envase` `createConfig` with computed schema (`getEnvaseAwsConfig({ path: 'aws' })` now exposes `schema`/`computed`, and `Config.aws` is typed as `AwsConfig`)
- Make container port configurable via `APP_PORT` env var in `Dockerfile` (healthcheck and `EXPOSE` now honor the override)
- Bump Node base image to `24.15.0-trixie-slim`
- Update dependencies across aws, drizzle, biomejs, vitest, awilix, and types groups; notable bumps include `opinionated-machine` 6.10.1 → 6.13.2, `@lokalise/api-contracts` 6.5.3 → 6.8.0, `@scalar/fastify-api-reference` 1.44.26 → 1.49.8, `bullmq` 5.70.0 → 5.72.0, `postgres` 3.4.8 → 3.4.9, `undici` 7.24.5 → 7.25.0, `ioredis` 5.9.3 → 5.10.1, `redis-semaphore` 5.6.2 → 5.7.0, plus dev-only bumps to `@readme/openapi-parser` 5.5.0 → 6.0.1 and `mockttp` 4.2.3 → 4.3.1

## [1.5.1] - 2026-03-25

- Add Docker build and healthcheck test script (`scripts/docker-healthcheck-test.sh`)
- Add conditional GitHub Actions workflow that validates the Docker image on Dockerfile changes
- Add Docker-compatible env file (`.env.docker-test`) for container-based testing

## [1.5.0] - 2026-02-22

- Replace LocalStack with [fauxqs](https://github.com/kibertoad/fauxqs) for local AWS service emulation (SQS/SNS)
- Add `AbstractSnsSqsConsumer` base class mirroring `AbstractRabbitMQTopicConsumer` pattern
- Add `sqsClient`, `snsClient`, `stsClient`, and `snsConsumerErrorResolver` DI registrations
- Add sample `UserEventConsumer` (SNS->SQS) with `user.created` event handler
- Add fauxqs test helper for embedded library mode in tests

## [1.4.0] - 2026-02-16

- Migrate to new `opinionated-machine` DI patterns: `PublicDependencies` module augmentation, `InferModuleDependencies`, `InferPublicModuleDependencies`
- Migrate to unified `buildRestContract` from `@lokalise/api-contracts` (replaces `buildGetRoute` and other method-specific builders)
- Migrate to unified `sendByContract` from `@lokalise/backend-http-client` (replaces `sendByGetRoute` and other method-specific senders)
- Migrate to unified `buildFastifyRoute` and `injectByContract` from `@lokalise/fastify-api-contracts` (replaces `buildFastifyPayloadRoute`/`buildFastifyNoPayloadRoute` and `injectGet`/`injectPost`/`injectPatch`/`injectDelete`)
- Update `awilix` to v13, `opinionated-machine` to v6.10

## [1.3.4] - 2026-01-29
 - Add missing `unhandledExceptionPlugin`
 - Remove the error folder and replace it with `node-core`
 - Clean up unused dependencies

## [1.3.3] - 2026-01-28

Skip request logging for utility endpoints

## [1.3.2] - 2026-01-28

Switch to 1.0.0 beta drizzle

## [1.3.1] - 2026-01-28

Migrate envvars management to envase.

## [1.3.0] - 2026-01-27

* Use newer version of OTel instrumentation setup

* Remove New Relic instrumentation

* Add optionalDependencies to ensure consistent lockfile regeneration

* Update dependencies

## [1.2.3] - 2026-01-27

Remove passing '-' as JWT secret private key to utilize Verify-only mode.

## [1.2.2] - 2026-01-19

Move OpenAPI spec validation to e2e test.

## [1.2.1] - 2026-01-19

Improve error logging.

## [1.2.0] - 2025-09-17

Remove promise wrappers from healthchecks that already relied on synchronous storage, populated asynchronously. This reduces the overhead of healthcheck endpoint and works more reliably in a heavily loaded sytem.

## [1.1.0] - 2025-09-17

Smoketest script added into CI, now it will start an application and wait for the healthcheck to pass, and shutdown the application, or timeout in 15 seconds.

## [1.0.0] - 2025-07-30

### Changes

`@lokalise/healthcheck-utils` `v4.0.1` -> `v5.1.0`

With this update, we simplified the work with healthcheck wrappers.

Before the wrapper looked like this:

 ```typescript
 export const redisHealthCheck: HealthChecker = (
    app: FastifyInstance,
): Promise<Either<Error, true>> => {
    const checkResult = app.diContainer.cradle.healthcheckStore.getHealthcheckResult('redis')

    if (checkResult === false) {
        return Promise.resolve({
            error: new Error('Redis healthcheck not positive in store'),
        })
    }
    return Promise.resolve({ result: true })
}
```

The new wrapper looks like this:
```typescript
export const redisHealthCheck: HealthChecker = (
    app: FastifyInstance,
): Promise<Either<Error, true>> => {
    return app.diContainer.cradle.healthcheckStore.getAsyncHealthCheckResult('redis')
}
```

To migrate, you need to replace `getHealthcheckResult` with `getAsyncHealthCheckResult` in your healthcheck wrappers.

Another thing that comes with this update is that now the `getHealthcheckResult` internally doesn't return only `true/false`, but also an error if the healthcheck failed. This means that you can now return a more descriptive error message in your healthcheck wrappers.
