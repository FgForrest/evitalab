import { errorMessage } from '@/utils/error'
import {
    QueryTelemetryInjectionError,
    QueryTelemetryInjectionFailureReason
} from '@/modules/console/exception/QueryTelemetryInjectionError'

/**
 * Value of the `queryTelemetry` requirement requesting the telemetry including the formula plan.
 */
const queryTelemetryWithPlan: Readonly<{ plan: boolean }> = { plan: true }

/**
 * Returns a copy of a REST query body that additionally requests the query telemetry
 * (`"require": { "queryTelemetry": { "plan": true } }`).
 *
 * - a blank body is treated as `{}`;
 * - the body must be a JSON object, and its `require`, when present, an object too — anything else throws
 *   {@link QueryTelemetryInjectionError} with reason `Unparseable`;
 * - an already present `queryTelemetry` (`true`, an object, anything but `false`) is left alone and the
 *   **original text** is returned, so the injection is idempotent; `false`, which leaves the requirement out on the
 *   server, is replaced. A changed body is re-serialized (pretty-printed).
 *
 * Numbers are carried over through the native JSON parser, so integers above 2^53 in the body would lose precision
 * in the sent copy — evitaDB query bodies practically never contain such values.
 */
export function injectQueryTelemetry(body: string): string {
    const source: string = body.trim().length === 0 ? '{}' : body
    let parsed: unknown
    try {
        parsed = JSON.parse(source)
    } catch (e) {
        throw new QueryTelemetryInjectionError(QueryTelemetryInjectionFailureReason.Unparseable, errorMessage(e))
    }
    if (!isJsonObject(parsed)) {
        throw new QueryTelemetryInjectionError(
            QueryTelemetryInjectionFailureReason.Unparseable,
            'the body is not a JSON object'
        )
    }

    const require: unknown = parsed['require']
    if (require != undefined && !isJsonObject(require)) {
        throw new QueryTelemetryInjectionError(
            QueryTelemetryInjectionFailureReason.Unparseable,
            'the `require` of the body is not a JSON object'
        )
    }
    if (require != undefined && 'queryTelemetry' in require && require['queryTelemetry'] !== false) {
        return body
    }

    const injected: Record<string, unknown> = {
        ...parsed,
        require: {
            ...(require ?? {}),
            queryTelemetry: queryTelemetryWithPlan
        }
    }
    return JSON.stringify(injected, undefined, 2)
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
    return value != null && typeof value === 'object' && !Array.isArray(value)
}
