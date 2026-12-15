import { useEffect } from 'react';
import { Image } from 'react-native';

import { accountLabel, type Bank, type BankAccount } from '../data';
import { feel } from '../feel';
import { recordDeposit, useWallet } from '../store';
import { useAnswers, type Source } from './checks';
import { Mark } from './marks';
import { IconTile } from './ui';

export function BankMark({ bank }: { bank: Bank }) {
  if (!bank.mark) return <IconTile name="bank" />;
  return <Image source={bank.mark} accessible={false} aria-hidden style={{ width: 40, height: 40, borderRadius: 10 }} />;
}

export function refundSources(account: BankAccount): Source[] {
  return [
    { title: 'IRS', sub: '2025 tax refund in your name', result: 'Approved', left: <Mark name="irs" size={40} /> },
    { title: 'Treasury’s Fiscal Service', sub: 'Via the Federal Reserve’s FedNow Service', result: 'Sent', left: <Mark name="fiscal" size={40} /> },
    { title: account.bank.name, sub: accountLabel(account), result: 'Received', left: <BankMark bank={account.bank} /> },
  ];
}

function Transfer({ account }: { account: BankAccount }) {
  const step = useAnswers(refundSources(account).length, {
    onLast() {
      recordDeposit(account, 'deposited');
      feel('success', 'success');
    },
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
