import { BaseApiClient } from "./BaseApiClient.js";

export class TransfersClient extends BaseApiClient {
  constructor(request) {
    super(request);
  }

  authOptions(token) {
    return {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    };
  }

  async list(token, status) {
    const options = this.authOptions(token);

    if (status) {
      options.params = { status };
    }
    return this.sendRequest("GET", "/api/transfers", options);
  }

  async getById(token, id) {
    const options= this.authOptions(token);
    return this.sendRequest("GET",`/api/transfers/${id}`,options);
}

async create(token, payload,idempotencyKey)
{
    const options = this.authOptions(token);
    options.data = payload;

    if(idempotencyKey)
    {
        options.headers["Idempotency-Key"] = idempotencyKey;
    }
    return this.sendRequest("POST","/api/transfers",options)
}
async updatePut(token, id, payload)
{
    const options= this.authOptions(token);
    options.data=payload;
    return this.sendRequest("PUT",`/api/transfers/${id}`,options);
}

async updatePatch(token, id, payload)
{
    const options= this.authOptions(token);
    options.data=payload;

    return this.sendRequest("PATCH", `/api/transfers/${id}`,options);
}

async remove(token, id){
    const options= this.authOptions(token);
    return this.sendRequest("DELETE",`/api/transfers/${id}`,options);
}


}
