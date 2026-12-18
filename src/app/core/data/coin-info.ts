export interface CoinInfo {
  category: string;
  about: string;
}

export const COIN_INFO: Record<string, CoinInfo> = {
  BTC: { category: 'Store of value', about: 'The first cryptocurrency, launched in 2009. Fixed supply of 21 million coins, secured by proof-of-work mining.' },
  ETH: { category: 'Smart contracts', about: 'A programmable blockchain that runs smart contracts and most DeFi and NFT apps. Uses proof-of-stake since 2022.' },
  SOL: { category: 'Smart contracts', about: 'A high-throughput layer 1 chain built for fast, cheap transactions. Combines proof-of-stake with proof-of-history.' },
  BNB: { category: 'Exchange token', about: 'Native coin of the BNB Chain and used for fees and discounts on the Binance exchange.' },
  XRP: { category: 'Payments', about: 'Token of the XRP Ledger, designed for fast cross-border settlement between financial institutions.' },
  ADA: { category: 'Smart contracts', about: 'Proof-of-stake layer 1 chain developed through peer-reviewed research and a formal-methods approach.' },
  DOGE: { category: 'Meme coin', about: 'Started in 2013 as a joke based on the Shiba Inu meme. Proof-of-work chain with no supply cap.' },
  AVAX: { category: 'Smart contracts', about: 'Layer 1 platform with a primary network and custom subnets, known for quick transaction finality.' },
  DOT: { category: 'Interoperability', about: 'Polkadot connects separate blockchains (parachains) that share security through a central relay chain.' },
  LINK: { category: 'Oracle', about: 'Chainlink supplies off-chain data such as prices to smart contracts through a decentralized oracle network.' },
  LTC: { category: 'Payments', about: 'A 2011 fork of Bitcoin with faster blocks and a different hashing algorithm, aimed at everyday payments.' },
  ATOM: { category: 'Interoperability', about: 'The Cosmos Hub token. Cosmos is a network of independent chains that talk to each other over IBC.' },
  UNI: { category: 'DeFi', about: 'Governance token of Uniswap, a decentralized exchange built on automated market makers.' },
  NEAR: { category: 'Smart contracts', about: 'A sharded proof-of-stake layer 1 chain focused on easy onboarding for developers and users.' },
  APT: { category: 'Smart contracts', about: 'Layer 1 chain written in the Move language, built by developers who worked on Meta\'s Diem project.' },
  ARB: { category: 'Layer 2', about: 'Governance token of Arbitrum, an Ethereum rollup that batches transactions to lower fees.' },
  OP: { category: 'Layer 2', about: 'Governance token of Optimism, an Ethereum optimistic rollup and the base of the OP Stack.' },
  SUI: { category: 'Smart contracts', about: 'Layer 1 chain using the Move language and an object-based model that lets many transactions run in parallel.' },
  FIL: { category: 'Storage', about: 'Filecoin is a decentralized storage network where providers are paid to store data.' },
  TRX: { category: 'Smart contracts', about: 'TRON is a chain with low fees, widely used for stablecoin transfers, mainly USDT.' },
};
