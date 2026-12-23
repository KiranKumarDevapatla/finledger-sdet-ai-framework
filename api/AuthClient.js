import { BaseApiClient } from "./BaseApiClient.js";

export class AuthClient extends BaseApiClient{
    constructor(request){
        super(request);
    }

    async register(payload){
        return this.sendRequest("POST", "/api/auth/register", { data: payload });
    }

    async login(email,password){
        return this.sendRequest("POST","/api/auth/login",{data:{email,password}})
    }

    async getProfile(token){
        const options = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
        return this.sendRequest("GET", "/api/accounts/me", options);
    }
}


