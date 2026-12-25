import { faker } from "@faker-js/faker";

export function buildTransferPayload(overrides = {}) {
  const payload = {
    receiverEmail: "bob@finledger.test",
    amount_cents: faker.number.int({ min: 100, max: 5000 }),
    currency: "USD",
    reference: `INV-${faker.string.alphanumeric(6)}`,
    note: faker.finance.transactionDescription(),
  };

  return{
    ...payload,...overrides
  }
}
