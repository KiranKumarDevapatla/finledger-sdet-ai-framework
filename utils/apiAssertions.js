import { expect } from "@playwright/test";
import Ajv from "ajv";

const ajv = new Ajv({allErrors:true});

export async function assertValidSchema(response,schema){
    const validate = ajv.compile(schema);
    const responseBody= await response.json();

    const isValid= validate(responseBody);
    expect(isValid, JSON.stringify(validate.errors,null, 2)).toBe(true);
}

export function assertJsonContentType(response){
    expect(response.headers()["content-type"]).toContain("application/json");

}
export function assertResponseTime(durationMs, maxMs=1000)
{
expect(
    durationMs,
    `Expected response under ${maxMs}ms, got ${Math.round(durationMs)}ms`,
  ).toBeLessThan(maxMs);}