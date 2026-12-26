import { BaseApiClient } from "./BaseApiClient.js";

export class AiClient extends BaseApiClient{
    constructor(request){
        super(request)
    }

    async getOpenApi(){
        return this.sendRequest("GET", "/api/openapi.json");
    }

    async assessRisk(token, payload){
        return this.sendRequest("POST", "/api/ai/risk-assess", {
            headers: {
                Authorization: `Bearer ${token}`
            },
            data: payload
        })
    }
}