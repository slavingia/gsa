import { useEffect } from 'react';

import { accountLabel, type BankAccount } from '../data';
import { feel } from '../feel';
import { recordDeposit, useWallet } from '../store';
import { useAnswers, type Source } from './checks';

export function refundSources(account: BankAccount): Source[] {
  return [
    { title: 'IRS', sub: '2025 tax refund in your name', result: 'Approved', icon: 'calc' },
    { title: 'Treasury’s Fiscal Service', sub: 'Via the Federal Reserve’s FedNow Service', result: 'Sent' },
    { title: account.bank, sub: accountLabel(account), result: 'Received', icon: 'bank' },
  ];
}

function Transfer({ account }: { account: BankAccount }) {
  const step = useAnswers(refundSources(account).length, () => {
    recordDeposit(account, 'deposited');
    feel('success', 'success');
  });
  useEffect(() => {
    recordDeposit(account, step);
  }, [account, step]);
  return null;
}

export function RefundTransfer() {
  const { deposit } = useWallet();
  return deposit && deposit.step !== 'deposited' ? <Transfer account={deposit.account} /> : null;
}
