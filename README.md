# node-service-template

## Versioning

Please bump the version in `package.json` and add description of changes into `CHANGELOG.md` when making changes.

When synchronizing services built with the template with the upstream changes, please bump the version in `package.json` to reflect the step up to which the changes are synchronized.

## Overview

`node-service-template` provides a "battery-included" starter template for building enterprise Node.js webservices.

It comes with the following out-of-the-box:

- [fastify](https://www.fastify.io/docs/latest/) as a basis for the general web application skeleton;
- Modular, domain-driven structure that encourages separation of concerns;
- Server/app separation, for convenient bootstrapping in e2e tests;
- [Global error handler](./src/infrastructure/errors/errorHandler.ts);
- JSON-based, single line standardized [logging](./src/infrastructure/logger.ts);
- Automatic population of `req.id` for incoming requests based on `x-request-id` header, or generation of new UUID if none is set, for the purposes of distributed tracing.

Mechanisms:

- Type-safe [config management](./src/infrastructure/config.ts);
- [Dependency injection](./docs/dependency-injection.md) (using [awilix](https://github.com/jeffijoe/awilix));
- [Scheduling](./docs/scheduling.md) (using [toad-scheduler](https://github.com/kibertoad/toad-scheduler)
  and [redis-semaphore](https://github.com/swarthy/redis-semaphore));
- Type-safe message queue handling, using [message-queue-toolkit](https://github.com/kibertoad/message-queue-toolkit) framework;
- Type-safe [dependency mocking](./src/app.mock.spec.ts) for tests;

Scaffolding:

- [Periodic in-memory jobs](./src/infrastructure/jobs/AbstractPeriodicJob.ts);
- [Durable enqueued Redis jobs](./src/infrastructure/jobs/AbstractEnqueuedJobProcessor.ts);
- [API client](./src/integrations/FakeStoreApiClient.ts), using opinionated high-performance [backend client](https://www.npmjs.com/package/@lokalise/backend-http-client), based on [undici](https://www.npmjs.com/package/undici)
- [AWS configuration loading](./src/infrastructure/aws/awsConfig.ts)

Basic building block examples:

- [Repository](./src/modules/users/repositories/UserRepository.ts) (using [drizzle](https://orm.drizzle.team/));
- [Domain service](./src/modules/users/services/UserService.ts);
- [Controller](./src/modules/users/controllers/UserController.ts);
- [Route](./src/modules/users/routes/userRoutes.ts);
- [Schema](packages/api-contracts/src/userSchemas.ts) (published independently as [`@node-service-template/api-contracts`](packages/api-contracts));
- [e2e test](./src/modules/users/controllers/UserController.e2e.spec.ts);

Plugins:

- [JWT](./src/plugins/jwtTokenPlugin.ts) plugin (using [@fastify/jwt](https://github.com/fastify/fastify-jwt));

Scripts:

- [Generate](./scripts/generateOpenApi.ts) OpenAPI specification from your route definitions;
- [Validate](./scripts/validateOpenApi.ts) your OpenAPI specification;
- [GenerateJwt](./scripts/generateJwt.ts) generate jwt for dev usage.

Service template also comes with a curated set of plugins [installed](./src/app.ts):

- `@fastify/helmet` (security headers)
- `@fastify/swagger` (OpenAPI specification generation)
- `@fastify/awilix` (dependency injection)
- `@fastify/schedule` (scheduling background jobs)
- `@fastify/auth` (authentication)
- `@scalar/fastify-api-reference` (OpenAPI specification website)
- `fastify-graceful-shutdown` (handling `SEGTERM` gracefully)
- `fastify-no-icon` (avoiding warnings when sending GET calls via browser)
- `@lokalise/fastify-extras` -> `metricsPlugin` (exposing Prometheus metrics)
- `@lokalise/fastify-extras` -> `bullMqMetricsPlugin` (BullMQ queue metrics such as `bullmq_jobs_count` on the same
  Prometheus endpoint, port 9080, collected every 5 seconds. Every instance reports the whole queue, so aggregate across
  pods with `avg` or `max`, not `sum`)
- `@lokalise/fastify-extras` -> `requestContextProviderPlugin` (storing requestId in AsyncLocalStorage and populating
  requestContext on request)
- `@lokalise/observability` -> `OpenTelemetryTransactionManager` (creating custom OpenTelemetry spans for background jobs)
- `@lokalise/observability` -> `BugsnagErrorReporter` (reporting errors to BugSnag)
- `@lokalise/fastify-extras` -> `amplitudePlugin` (tracking events in Amplitude)
- `@lokalise/fastify-extras` -> `commonHealthcheckPlugin` (registering public healthchecks)

Note that some of the fastify-extras plugins may not be relevant for you (e. g. if you are not using Prometheus, New
Relic or Bugsnag). In that case you should remove the plugins and delete everything that breaks when you attempt to
build the project.

We recommend you to create your own `@your-org/fastify-extras` package and create your own mix of vendor plugins that
are relevant for the technological stack of your organization, and replace `@lokalise/fastify-extras` with it.

## Repository structure

```
src/                     the service
test/                    test helpers, fakes and fixtures
scripts/                 CLI commands and tooling
perf/                    local load-test stack
docs/                    documentation
packages/api-contracts/  API contracts, published to npm
```

The repository holds one service, which lives at the root. It is a pnpm workspace only because the
contracts are published as a separate package. The service consumes them via
`@node-service-template/api-contracts` (`workspace:*`), from the compiled `dist`, so these scripts
build the contracts first:

| Command            | What it does                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `pnpm run build`   | Builds the contracts, then the service                                                                                   |
| `pnpm run dev`     | Builds the contracts, then starts the service in watch mode                                                              |
| `pnpm run lint`    | Builds the contracts, then lints the service and the contracts                                                           |
| `pnpm run test`    | Builds the contracts, then runs the tests                                                                                |
| `pnpm run test:ci` | Starts the Docker stack, applies test migrations, builds the contracts, runs the tests with coverage and stops the stack |

## Getting Started

1. Make sure your node version is compatible with the requirements in [package.json](package.json). We are working with `node >= 24` and recommend using a version manager, such as [nvm](https://github.com/nvm-sh/nvm), to manage multiple Node versions on your device if needed.

2. Install [pnpm](https://pnpm.io/installation) (this project uses pnpm as its package manager — the exact version is pinned in the `devEngines.packageManager` field of [package.json](package.json), and a mismatch hard-fails). Corepack is deliberately not used; install pnpm directly:

   ```shell
   npm install -g pnpm@12.16.1
   ```

3. Install all project dependencies:

   ```shell
   pnpm install
   ```

4. Optionally create a `.env.development.local` file for secrets and anything you want to change
   locally. The start and db scripts load [.env.development](.env.development) first and
   `.env.development.local` on top, so the service runs without it, and it only needs the values
   you override.

5. Launch all the infrastructural dependencies locally:

   ```shell
   pnpm run docker:start:dev
   ```

   This starts PostgreSQL, Valkey (Redis-compatible), RabbitMQ, and [fauxqs](https://github.com/kibertoad/fauxqs) (local SQS/SNS emulator).
   - Database is initialized via [scripts/db/init-dbs.sh](./scripts/db/init-dbs.sh).
   - SQS/SNS queues, topics, and subscriptions are seeded from [scripts/fauxqs-init.json](./scripts/fauxqs-init.json). The service only locates them, see [SNS/SQS resources](#snssqs-resources).

   In tests, fauxqs runs as an embedded library (no Docker required) and is seeded by [test/FauxqsHelper.ts](./test/FauxqsHelper.ts).

6. Run migrations to synchronize your database schema with defined models:

   ```shell
   pnpm run db:apply-migrations
   ```

7. To run application:

   ```shell
   pnpm run dev
   ```

   This builds the API contracts first, then starts the service in watch mode.

   > **_NOTE:_** By default all calls to the `node-template` app will require a valid JWT token, hence authentication errors when running the application are expected if you haven't yet followed the steps in [Create jwt for dev usage](#create-jwt-for-dev-usage).

### Drizzle Migrations

We use [Drizzle](https://orm.drizzle.team/) as convenient mechanism for building queries.

In order to automatically generate a new migration,

1. Edit an existing schema file or add a new one to [src/db/schema](./src/db/schema);
2. Run `node --run db:generate-migrations -- --name {migrationName}`, where `customName` is a short message describing your change separated by underscores (`_`);
3. Run `node --run db:apply-migrations` to apply your new migration.

To remove a migration that has not been applied anywhere, delete its directory under
[src/db/migrations](./src/db/migrations).

### Tests

Before running your tests, make sure to run

```shell
node --run test:migrate
```

To initialize your test database and/or apply your latest schema changes.

### Environment files

The file names follow the [Vite convention](https://vite.dev/guide/env-and-mode#env-files): one file
per mode, and a gitignored `.local` file on top of it for your own overrides. The schema defaults in
[src/infrastructure/config.ts](./src/infrastructure/config.ts) take the place of Vite's generic
`.env`. There is no `.env` or `.env.local`, because Vite loads those in every mode, tests included.

| File                     | Committed | Read by                                                                                    | Purpose                                                                                                      |
| ------------------------ | --------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `.env.development`       | yes       | start, db and script commands                                                              | Local development values (localhost hosts, local credentials). Never read by tests or deployed environments. |
| `.env.development.local` | no        | start, db and script commands, on top of `.env.development`                                | Your secrets and personal overrides for local development. Optional.                                         |
| `.env.test`              | yes       | tests ([test/envSetupHook.ts](./test/envSetupHook.ts)), `test:migrate`, Docker healthcheck | Every variable the test suite runs with: test database, in-process fakes, vendors switched off.              |
| `.env.test.local`        | no        | tests and `test:migrate`, on top of `.env.test`                                            | Your personal overrides for test runs, for example a database on another port. Optional.                     |
| `.env.docker-test`       | yes       | [scripts/docker-healthcheck-test.sh](./scripts/docker-healthcheck-test.sh)                 | Overrides on top of `.env.test` for the container healthcheck.                                               |

A variable that needs a value in every environment gets a schema default, set to the production
value. A variable that has a sensible local value but must be set explicitly in deployed
environments (a hostname, a connection URL) has no schema default and goes in `.env.development`
and `.env.test`, so a missing value stops the service from starting instead of pointing it at
`localhost`.

All supported variables, with their defaults, are documented in [docs/environment-variables.md](./docs/environment-variables.md), generated from the config schema.

`getConfig()` enables envase's `emptyStringAsUndefined`, so an empty value (`KEY=`) counts as unset: the schema default applies, optional variables stay `undefined` and required ones fail validation.

### SNS/SQS resources

The service never creates SNS/SQS resources. Consumers built on
[AbstractSnsSqsConsumer](./src/infrastructure/AbstractSnsSqsConsumer.ts) only locate their topic,
queue and subscription, and the service fails to start when one is missing. The one thing a
consumer still writes is its subscription filter policy, derived from the message types its
handlers accept.

Every topic, queue and subscription must therefore exist before the service starts:

- **Deployed environments:** topics, queues, DLQs, queue policies and subscriptions are declared in
  Terraform in `infra/<env>/sns-sqs.tf`, using the
  [`spacelift.io/lokalise/tf-mod-aws-sns-sqs/default`](https://github.com/lokalise/tf-mod-aws-sns-sqs)
  module.
- **Local development and PR environments:** the shared fauxqs is seeded from the `init.json` of
  [`lokalise/dev-localstack`](https://github.com/lokalise/dev-localstack). This repository's
  `docker compose` fauxqs is seeded from [scripts/fauxqs-init.json](./scripts/fauxqs-init.json).
- **Tests:** the in-process fauxqs is seeded by [test/FauxqsHelper.ts](./test/FauxqsHelper.ts).

### OpenAPI specification

You can access OpenAPI specification of your application, while it is running, by opening [/documentation](http://localhost:3000/documentation)

### Schema validation

Validation uses [zod](https://zod.dev) 4.5. Schemas that are parsed at runtime (API contracts, message
payloads, job payloads, database row schemas) are wrapped in `z.compile()`, which returns a clone
backed by an ahead-of-time compiled parser. Valid input takes the compiled path; invalid input falls
back to the regular parser, so error reporting and generated JSON Schema are unchanged.

Two rules when adding schemas:

- Compile the final schema. `.extend()`, `.omit()`, `.refine()` and friends applied to a compiled
  schema return an uncompiled one.
- Skip `z.compile()` for schemas parsed once per process (environment config, CLI arguments). The
  compilation step costs more than the single parse saves.

The alternative is the global `import 'zod/compile'` side-effect import, which compiles every schema
constructed afterwards on first parse. This template uses explicit calls instead, so compilation does
not depend on module evaluation order and behaves the same under vitest as it does in `src/server.ts`.

### Error handling

Errors are modelled with [`@lokalise/errors`](https://www.npmjs.com/package/@lokalise/errors).
Client-facing errors are `PublicError` subclasses, internal ones `InternalError` subclasses. Every class
carries a literal `code`, and public errors add an `ErrorType` that determines the HTTP status.

- Public error definitions (`definePublicError()`) live in the
  [api-contracts package](./packages/api-contracts/src/userErrors.ts), next to the contracts that
  reference them via `mergeErrorSchemasByStatusCode()`. The error payload is therefore part of the
  contract and generated OpenAPI spec, and clients can parse it with the same schema.
- The owning module binds each definition to a class, e.g.
  [UserNotFoundError.ts](./src/modules/users/errors/UserNotFoundError.ts), and throws it from its
  services. Match errors with the static `isInstance()` guard, not `instanceof`.
- The [global error handler](./src/infrastructure/errors/errorHandler.ts) turns a `PublicError` into
  `error.httpStatusCode` plus `error.toPayload()`, and reports and logs anything mapped to a 5xx.

### OpenTelemetry instrumentation

There is an OpenTelemetry integration included, using the gRPC exporter. See [environment variable configuration]() for the details on configuring it.

It should work out-of-the-box for all incoming HTTP requests, as long as correct exporter URL is configured.

### Profiling and local load testing

Continuous CPU, wall-clock and heap profiling with [Grafana Pyroscope](https://grafana.com/docs/pyroscope/latest/) is wired in through [`@lokalise/pyroscope-profiling`](https://www.npmjs.com/package/@lokalise/pyroscope-profiling): the profiler starts in [serverInternal.ts](./src/serverInternal.ts) and `pyroscopeProfilingPlugin` labels every request's samples with its route. It is off unless `PYROSCOPE_ENABLED=true`, and never on under `NODE_ENV=test`.

[`perf/`](./perf) holds a local load-test stack built on it: the service as a host process, its datastores in containers, [k6](https://grafana.com/docs/k6/latest/) driving it, a database probe counting what each run cost in statements, and Pyroscope profiling it on request.

```shell
node --run perf:run:smoke                  # up, one pass per journey, down
node --run perf:run -- --profiling --keep  # up, 60s of load, profiled, left up
node --run perf:analyze                    # where the time went
node --run perf:down
```

See [perf/README.md](./perf/README.md) for the full guide.

### Create jwt for dev usage

You have multiple options to ease your development:

1. Comment `onRequest` hook for JWT verification [here](./src/plugins/jwtTokenPlugin.ts)
2. Generate a valid JWT with provided [generateJwt](./scripts/generateJwt.ts) script

#### Generate JWT script

- Script requires public-private key pair encrypted with `RS256` algorithm:

  ```shell
  mkdir -p ./scripts/keys && ssh-keygen -t rsa -b 4096 -m PEM -f ./scripts/keys/jwtRS256.key
  # Don't add passphrase
  openssl rsa -in ./scripts/keys/jwtRS256.key -pubout -outform PEM -out ./scripts/keys/jwtRS256.key.pub
  ```

- Default file names are `jwtRS256.key` for private key and `jwtRS256.key.pub`
  for public key
- Run JWT generate script:

  ```shell
  node --run jwt:generate
  ```

- Your public key and token will be printed to console to make things easier. This is an example output:

  ```
  Public key:
  -----BEGIN PUBLIC KEY-----||MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAt+2fSaw+mjbQpbPYcGv7||A0zs+P1yuCcM4LzTRpMmtXCoxCg3hwVZUM9HoxM4NxSga5A/jdHDhn1qEgQF38cX||N/wG+cRx1YfxDV2fSYxO9ouh+0J+uJaAXs0kWM0oAojrcMI4q1PcTeCFBvKDR+ei||Nu5auiRe7yrBfQTqsSmvEDRlnhUnF24CnNQPuzeN4Qe8LmcXuwimEyAi9Tf7hXBN||H31j+jnUfIq9Yy7EsbmZhW3aEmQlmR6RY/9g+IEzbpmBoYznYsxmvtODpay7n+NY||zWtOdtJC9eKDaOs3wYjDR0G9uHe00ZIBiNfZWRGfTS/3+Sl9Yx8UesVpg8WqbkxC||LwAABtA5/WiKYxp3wsx4Qu9ooZwiE6tlgsb3hZAeusNODQ+rZsoiCowxNNfZ0fvj||veaBxDz7xB4t9fST9rsBJewPna3oFMlEPxigyv4ogFo60V9Ds6e8GHuYevSUeS34||BimjE2T0uE+HYatEmUY5tHRhTgBKP+Ty9dY2I9dpPDSl/nM63PmmbqSr7DIBreh4||pr3LwEPtffpaAY/YdQ0ypAVc7xuQMreTlzEsAFzbwnfI5eTT9oxZHBb1ulrnei1e||w6yxZ93j2UmCnaXPrTWsqyr/tXH4/sfLjqkY7Upj/zl7i0FlDAxtdv3qGg5Ozpj/||8OXPuK2d9Kv7C58uaVhO5bsCAwEAAQ==||-----END PUBLIC KEY-----||
  JWT:
  eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJjbGFpbSI6InZhbHVlIiwiaWF0IjoxNjc2OTU4MDgwfQ.ssp6cX8Juv5a56VB-w4Nhdi1XmEyTsbPc9zBre2XylHnXvGdkx38GYYXAP9UDUAw4lkU7GE0FA8wlMitB3iFPKHLDWU8d-E1W0fV6GXAAngMMRrZeRCREYGx3FchEj8ufY4_7i4jGdA2ph8WOgrTqrpjJRjYYuClFYuCgH8QsRIeCnLo_UU3AhmqJ1FnUUXYK4lpk5ssvuUR3OZR4nexNZJEsIbL_584_FHc7duui7WMQ9fvBInNG4FRu3d2ZPC9RejAlV5sRk8H0HpLORM54h4SfeUXiapNnu7Td_in_3YmhdwBVugnxDdATUBMjHbSSjxn0UWCFD2whTxFOFS6rICGWhUMViRQ9fSljwiEaAkYGwRSOKB0McYXucYmxvjyBJo2ngFEGuymJi7Ow6cjNfri6BoiCoZwQfkvAzsrTYzR4lGV7lG7o4GpX4aoUTwnndvDtvxNzHtb4ssilfFFnvRQC63v9ybIRkIBhm9GaSepoPDw9lrblImnS13-WEPWy2l5_wIeYZUSPvlPIS3SV17b9ohGoNzk-axmB5QG1PvLYpZ2_t0z7h5od2vw5ZTPNOQ-RhNSu28REd4Mp0xHySYsn0ukf4kZHPUoGbMIuIMg6WhVTsz7V4n0nd1iPIjBfJjWM5dDSZfQvg4whwO1jeaE4BXxpjeiFqxf_tOT1QM
  Verified payload:
  {"claim":"value","iat":1676958080}
  ```

- Copy your public key to `JWT_PUBLIC_KEY` in your `.env.development.local` file. Make sure to replace occurrences of `||` in your key with new lines

- Restart the application to load the new public key:

  ```shell
  node --run start:dev
  ```

- Use your token to authenticate through bearer authentication in your requests

#### Validate env var doc script

- Script will get all environment variables used in [config.ts](./src/infrastructure/config.ts) and validate that
  all are documented in [docs](./docs/environment-variables.md)

  ```shell
  node --run docs:validate
  ```
On successful validation, the script will print a message to the console:

```
✅ All environment variables are documented!
```
If any variable is not documented you will see a list of undocumented ones:

```
❌ Missing documentation for the following environment variables:
- VARIABLE_NAME
```

## Troubleshooting

- If you are running a service in a monorepo setup, it is launched in the background and you want to always force closing the service before attempting to restart, you can use `node --run free-ports`, which will kill an application running on the predefined port (in an OS-independent way).

## CLI Commands

To create a new CLI command, create a new file in the [scripts/cmd](./scripts/cmd) directory. The file should be self-executable and wrap its logic with [cliCommandWrapper](./scripts/utils/cliCommandWrapper.ts), which boots the app, parses and validates arguments, and handles logging, graceful shutdown, and exit codes.

To use arguments in your command, provide a zod schema to `cliCommandWrapper()`. CLI flags are derived from the schema itself — string, boolean, repeatable (array) and optional flags are supported, and the schema may end in `.transform()`/`.pipe()` to reshape flat flags into a nested args object. See [docs/cli-commands.md](./docs/cli-commands.md) for the full description of what is supported.

Create a new command in the `scripts` section of [package.json](package.json):

```json
"scripts": {
  "cmd:getUserImportJobs:dev": "node --env-file=.env.development --env-file-if-exists=.env.development.local scripts/cmd/getUserImportJobs.ts",
  "cmd:getUserImportJobs:prod": "node scripts/cmd/getUserImportJobs.js",
}
```

!!! **Be aware of extensions and node / typescript execution commands in command paths, as development environment differs from non-development.**

To run a command locally, use `node --run {npmScriptName} -- {arguments}`. Example:

```shell
node --run cmd:getUserImportJobs -- --queue=active
```

To run a command in a run-command pipeline, use `{npmScriptName} -- {arguments}` as a command argument. Example:

```shell
cmd:getUserImportJobs -- --queue=active
```
