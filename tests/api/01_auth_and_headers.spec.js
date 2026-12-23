import {test,expect} from '@playwright/test';
import { faker } from '@faker-js/faker';
import { AuthClient } from '../../api/AuthClient.js';

test("Register new user & verify security headers (201)", async({request})=>{
    const auth = new AuthClient(request);
    const user = {
        email: faker.internet.email().toLowerCase(),
        name: faker.person.fullName(),
        password: faker.internet.password({ length: 10 })
    };

    const response = await auth.register(user);

    expect(response.status()).toBe(201);
    expect(response.headers()["cache-control"]).toContain("no-store");

    const body = await response.json();
    expect(body.id).toBeDefined();
    expect(body.email).toBe(user.email.toLowerCase());
    expect(body.password_hash).toBeUndefined();
})

test("Login, JWT token & SLA validation (200)",async({request})=>{
    const auth= new AuthClient(request);
    const response = await auth.login("alice@finledger.test", "Alice@123");
    expect(response.status()).toBe(200);
    const body= await response.json();
    
    expect(response.headers()["cache-control"]).toContain("no-store");

    expect(auth.lastDurationMs).toBeLessThan(1000);
    const{token} =body;

    expect(typeof token).toBe("string");
    expect(body.token.length).toBeGreaterThan(0);

    

});

test("Unauthorized profile access (401)", async({request})=>{
    const auth = new AuthClient(request);

    const noTokenResponse = await auth.getProfile();
    expect(noTokenResponse.status()).toBe(401);

    const invalidTokenResponse = await auth.getProfile("invalid.jwt.token");
    expect(invalidTokenResponse.status()).toBe(401);
})