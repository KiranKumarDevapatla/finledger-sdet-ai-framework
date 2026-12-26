import { test as base , expect} from "@playwright/test";
import { faker } from "@faker-js/faker";
import { AuthClient } from "../api/AuthClient.js";
import { TransfersClient } from "../api/TransfersClient.js";
import { AiClient } from "../api/AiClient.js";

export const test = base.extend({
  authClient: async ({ request }, use) => {
    const client = new AuthClient(request);
    await use(client);
  },

  transferClient: async ({ request }, use) => {
    const transfer_client = new TransfersClient(request);
    await use(transfer_client);
  },

  aiClient: async({request},use )=>{
    const ai_client= new AiClient(request);
    await use(ai_client);
  },

  authSession: async ({ authClient }, use) => {
    const auth_session = {
      email: faker.internet.email().toLowerCase(),
      name: faker.person.fullName(),
      password: faker.internet.password({ min: 10 }),
    };

    const register_response = await authClient.register(auth_session);
    expect(register_response.status()).toBe(201);

    const login_response = await authClient.login(
      auth_session.email,
      auth_session.password,
    );
    expect(login_response.status()).toBe(200);

    const { token, user } = await login_response.json();
    await use({ token, user });
  },

 

});

export{expect}
