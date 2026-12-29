export class DashBoardPage{
    constructor(page){
        this.page=page;
        this.username= page.locator('#user-name');
        this.userbalance=page.locator('#user-balance');
        this.error_banner= page.locator('#error-banner');
        this.receiver_email= page.locator('#receiver-email');
        this.amount_cents = page.locator('#amount-cents');
        this.currency=page.locator('#currency');
        this.reference=page.locator('#reference');
        this.risk_btn=page.locator('#risk-btn');
        this.send_btn=page.locator('#send-btn');
        this.risk_result=page.locator('#risk-result');
        this.transfers_body= page.locator('#transfers-body');
    }

    async authenticateWithToken(token){
       await this.page.addInitScript((t)=>localStorage.setItem("finledger_token",t),token);
    }

    async goto()
    {
        await this.page.goto("/");
    }

    async sendTransfer({receiverEmail, amount_cents, currency, reference})
    {
        await this.receiver_email.fill(receiverEmail);
        await this.amount_cents.fill(String(amount_cents));
        await this.reference.fill(reference);
        await this.currency.selectOption(currency);
        await this.send_btn.click();
    }

    async checkAiRisk(){
        await this.risk_btn.click();
    }
}