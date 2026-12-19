import { Buffer } from 'buffer';
import { ethers } from 'ethers';
import bs58 from 'bs58';
import { isValidClassicAddress } from 'xrpl';
import { StrKey } from '@stellar/stellar-base';
import algosdk from 'algosdk';
import { getTokenMetadata } from '../../config/tokenMetadata';
import * as bitcoin from 'bitcoinjs-lib';
import * as SolanaWeb3 from '@solana/web3.js';
import type { SupportedChain } from '../crypto/types';
import type { TransactionIntent } from '../transactions/TransactionIntent';
import type { NetworkState } from '../network/types';
import { AssetAmountService } from '../assets/AssetAmountService';
import { litecoinNetwork } from '../crypto/litecoinNetwork';
import { ProviderFactory } from '../providers/ProviderFactory';
import { EvmProvider, ERC20_APPROVE_SELECTOR, EXACT_INPUT_SINGLE_SELECTOR, MULTICALL_SELECTOR, WETH_WITHDRAW_SELECTOR } from '../providers/EvmProvider';
import type { ChainAdapter, ChainAdapterContext, UnsignedTransactionDraft } from './types';

function utxoNetwork(chain: 'BITCOIN' | 'LITECOIN') {
  return chain === 'BITCOIN' ? bitcoin.networks.bitcoin : litecoinNetwork;
}

function validateUtxoAddress(address: string, chain: 'BITCOIN' | 'LITECOIN'): boolean {
  try {
    bitcoin.address.toOutputScript(address, utxoNetwork(chain));
    return true;
  } catch {
    return false;
  }
}

function validateBase5832(v:string){try{return bs58.decode(v).length===32;}catch{return false;}}
function validateXrp(v:string){return isValidClassicAddress(v);}
function validateStellar(v:string){return StrKey.isValidEd25519PublicKey(v);}
function validateAlgo(v:string){return algosdk.isValidAddress(v);}
function requireField<T>(v:T|undefined,name:string,chain:string):T{if(v===undefined||v===null||v==='')throw new Error(`${chain} construction blocked: ${name} unresolved.`);return v;}
function createDraft(intent:TransactionIntent,kind:UnsignedTransactionDraft['kind'],payload:Readonly<Record<string,unknown>>):UnsignedTransactionDraft{
 const base=intent.asset.decimals===undefined?undefined:AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals).toString();
 if(base!==undefined&&BigInt(base)<=0n)throw new Error('Transfer amount must be positive.');
 if(intent.amountUnit==='TOKEN'&&intent.asset.chain!=='EVM')throw new Error('Non-EVM token transfers are not supported.');
 return {draftVersion:'1.1.0',kind,chain:intent.asset.chain,asset:intent.asset.symbol,accountId:intent.accountId,intentId:intent.intentId,from:intent.from,to:intent.to,amount:intent.amount,amountUnit:intent.amountUnit,...(base!==undefined?{amountBaseUnits:base}:{}),network:intent.asset.network,...(intent.asset.chainId!==undefined?{chainId:intent.asset.chainId}:{}),...(intent.memo!==undefined?{memo:intent.memo}:{}),payload,signable:false};
}
function requireAvailable(s:NetworkState,chain:string){if(s.status!=='READY'||s.chain!==chain)throw new Error(`${chain} network state unavailable.`);}

const evm:ChainAdapter={chain:'EVM',validateRecipient:v=>ethers.isAddress(v),async buildDraft({intent,networkState}:ChainAdapterContext){
 requireAvailable(networkState,'EVM'); if(intent.asset.chainId!==undefined&&intent.asset.chainId!==networkState.chainId)throw new Error('EVM chain identity mismatch.'); if(!this.validateRecipient(intent.to))throw new Error('Invalid EVM recipient address.');

 // Swap (R1 of the approved Swap plan): intent.to is the spender (APPROVE)
 // or the router (SWAP) rather than a payment recipient - both still pass
 // validateRecipient above since both are real contract addresses.
 // Quote/amountOutMinimum are computed by the caller (SwapScreen, at
 // review time) and passed through as pre-resolved metadata; this adapter
 // only encodes exactly what it's given, same "never re-derive what was
 // already reviewed" discipline as the ERC-20 transfer gas path below.
 if(intent.metadata?.swapAction==='APPROVE'){
  if(!intent.asset.tokenContract||intent.asset.decimals===undefined)throw new Error('Approve construction blocked: token contract and decimals are unresolved.');
  const spender=requireField(intent.metadata.approveSpender,'approveSpender','EVM');
  if(!ethers.isAddress(spender))throw new Error('Approve construction blocked: invalid spender address.');
  const amount=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals);
  const data=EvmProvider.encodeErc20Approve(spender,amount);
  const provider=ProviderFactory.getProvider(intent.asset.symbol);
  if(!(provider instanceof EvmProvider))throw new Error('Approve construction blocked: no EVM provider is configured for this token.');
  const gasLimit=await provider.estimateContractCallGas(intent.from,intent.asset.tokenContract,data,ERC20_APPROVE_SELECTOR);
  return createDraft(intent,'EVM_ERC20_APPROVE',{type:'legacy',chainId:requireField(networkState.chainId,'chainId','EVM'),nonce:requireField(networkState.nonce,'nonce','EVM'),to:intent.asset.tokenContract,value:'0',gasLimit:gasLimit.toString(),gasPrice:requireField(networkState.gasPriceBaseUnits,'gasPriceBaseUnits','EVM'),data,tokenContract:intent.asset.tokenContract,spender,approveAmountBaseUnits:amount.toString()});
 }

 if(intent.metadata?.swapAction==='WETH_WITHDRAW'){
  // Manual WETH recovery (docs/native-eth-swap-plan.md S10) - standalone,
  // never part of a swap plan/intent. Calls WETH9 itself (intent.to must
  // be the WETH contract, not a router), burning the signer's own WETH
  // balance and paying them native ETH directly.
  if(!intent.asset.tokenContract||intent.asset.decimals===undefined)throw new Error('WETH withdraw construction blocked: token contract and decimals are unresolved.');
  if(intent.to.toLowerCase()!==intent.asset.tokenContract.toLowerCase())throw new Error('WETH withdraw construction blocked: target is not the WETH contract.');
  const amount=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals);
  const data=EvmProvider.encodeWethWithdraw(amount);
  const provider=ProviderFactory.getProvider(intent.asset.symbol);
  if(!(provider instanceof EvmProvider))throw new Error('WETH withdraw construction blocked: no EVM provider is configured.');
  const gasLimit=await provider.estimateContractCallGas(intent.from,intent.asset.tokenContract,data,WETH_WITHDRAW_SELECTOR);
  return createDraft(intent,'EVM_WETH_WITHDRAW',{type:'legacy',chainId:requireField(networkState.chainId,'chainId','EVM'),nonce:requireField(networkState.nonce,'nonce','EVM'),to:intent.asset.tokenContract,value:'0',gasLimit:gasLimit.toString(),gasPrice:requireField(networkState.gasPriceBaseUnits,'gasPriceBaseUnits','EVM'),data,tokenContract:intent.asset.tokenContract,withdrawAmountBaseUnits:amount.toString()});
 }

 if(intent.metadata?.swapAction==='SWAP'){
  if(!intent.asset.tokenContract||intent.asset.decimals===undefined)throw new Error('Swap construction blocked: tokenIn contract and decimals are unresolved.');
  const tokenOut=requireField(intent.metadata.tokenOut,'tokenOut','EVM');
  const feeTier=Number(requireField(intent.metadata.feeTier,'feeTier','EVM'));
  const amountOutMinimum=BigInt(requireField(intent.metadata.amountOutMinimumBaseUnits,'amountOutMinimumBaseUnits','EVM'));
  if(!ethers.isAddress(tokenOut))throw new Error('Swap construction blocked: invalid tokenOut address.');
  if(!Number.isInteger(feeTier)||feeTier<=0)throw new Error('Swap construction blocked: invalid fee tier.');
  const amountIn=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals);

  // Native ETH swap support (docs/native-eth-swap-plan.md S4). Absent
  // metadata.nativeEthLeg, this is the original ERC-20-to-ERC-20 path,
  // byte-for-byte unchanged from the approved Swap MVP.
  const nativeEthLeg=intent.metadata?.nativeEthLeg;

  if(nativeEthLeg==='WRAP_IN'){
   // ETH -> token: router's own pay() auto-wraps msg.value into WETH when
   // tokenIn===WETH9 (verified against v3-periphery PeripheryPayments.sol)
   // - one call, output routed straight to the pinned address, no
   // multicall/unwrap needed.
   const data=EvmProvider.encodeExactInputSingle({tokenIn:intent.asset.tokenContract,tokenOut,fee:feeTier,recipient:intent.from,amountIn,amountOutMinimum});
   const provider=ProviderFactory.getProvider(intent.asset.symbol);
   if(!(provider instanceof EvmProvider))throw new Error('Swap construction blocked: no EVM provider is configured.');
   const gasLimit=await provider.estimateContractCallGas(intent.from,intent.to,data,EXACT_INPUT_SINGLE_SELECTOR);
   return createDraft(intent,'EVM_SWAP_EXACT_INPUT_SINGLE',{type:'legacy',chainId:requireField(networkState.chainId,'chainId','EVM'),nonce:requireField(networkState.nonce,'nonce','EVM'),to:intent.to,value:amountIn.toString(),gasLimit:gasLimit.toString(),gasPrice:requireField(networkState.gasPriceBaseUnits,'gasPriceBaseUnits','EVM'),data,tokenIn:intent.asset.tokenContract,tokenOut,feeTier,amountInBaseUnits:amountIn.toString(),amountOutMinimumBaseUnits:amountOutMinimum.toString(),recipient:intent.from,nativeEthLeg});
  }

  if(nativeEthLeg==='UNWRAP_OUT'){
   // token -> ETH: swap output (WETH) routed to the ROUTER ITSELF, then
   // unwrapWETH9 sends native ETH to the pinned address - bundled in one
   // multicall so both succeed or the whole transaction reverts (verified
   // against v3-periphery IPeripheryPayments.sol / SwapRouter02's
   // inherited Multicall).
   const swapCalldata=EvmProvider.encodeExactInputSingle({tokenIn:intent.asset.tokenContract,tokenOut,fee:feeTier,recipient:intent.to,amountIn,amountOutMinimum});
   const unwrapCalldata=EvmProvider.encodeUnwrapWeth9(amountOutMinimum,intent.from);
   const data=EvmProvider.encodeMulticall([swapCalldata,unwrapCalldata]);
   const provider=ProviderFactory.getProvider(intent.asset.symbol);
   if(!(provider instanceof EvmProvider))throw new Error('Swap construction blocked: no EVM provider is configured.');
   const gasLimit=await provider.estimateContractCallGas(intent.from,intent.to,data,MULTICALL_SELECTOR);
   return createDraft(intent,'EVM_SWAP_EXACT_INPUT_SINGLE',{type:'legacy',chainId:requireField(networkState.chainId,'chainId','EVM'),nonce:requireField(networkState.nonce,'nonce','EVM'),to:intent.to,value:'0',gasLimit:gasLimit.toString(),gasPrice:requireField(networkState.gasPriceBaseUnits,'gasPriceBaseUnits','EVM'),data,tokenIn:intent.asset.tokenContract,tokenOut,feeTier,amountInBaseUnits:amountIn.toString(),amountOutMinimumBaseUnits:amountOutMinimum.toString(),recipient:intent.from,nativeEthLeg});
  }

  const data=EvmProvider.encodeExactInputSingle({tokenIn:intent.asset.tokenContract,tokenOut,fee:feeTier,recipient:intent.from,amountIn,amountOutMinimum});
  const provider=ProviderFactory.getProvider(intent.asset.symbol);
  if(!(provider instanceof EvmProvider))throw new Error('Swap construction blocked: no EVM provider is configured for this token.');
  const gasLimit=await provider.estimateContractCallGas(intent.from,intent.to,data,EXACT_INPUT_SINGLE_SELECTOR);
  return createDraft(intent,'EVM_SWAP_EXACT_INPUT_SINGLE',{type:'legacy',chainId:requireField(networkState.chainId,'chainId','EVM'),nonce:requireField(networkState.nonce,'nonce','EVM'),to:intent.to,value:'0',gasLimit:gasLimit.toString(),gasPrice:requireField(networkState.gasPriceBaseUnits,'gasPriceBaseUnits','EVM'),data,tokenIn:intent.asset.tokenContract,tokenOut,feeTier,amountInBaseUnits:amountIn.toString(),amountOutMinimumBaseUnits:amountOutMinimum.toString(),recipient:intent.from});
 }

 if(intent.amountUnit==='TOKEN'){
  if(!intent.asset.tokenContract||intent.asset.decimals===undefined)throw new Error('EVM token construction blocked: token contract and decimals are unresolved.');
  const metadata=getTokenMetadata(intent.asset.symbol);
  if(!metadata||metadata.tokenContract.toLowerCase()!==intent.asset.tokenContract.toLowerCase()||metadata.decimals!==intent.asset.decimals||networkState.chainId!==1)throw new Error('Untrusted token metadata or network.');
  const amount=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals);
  const data=EvmProvider.encodeErc20Transfer(intent.to,amount);

  // Real eth_estimateGas against the exact transfer being constructed - the
  // same `data` produced above is what gets signed, never re-encoded.
  // `intent.from` is the address the rest of the pipeline already treats as
  // the signer (and that ProtectBeforeSendService verifies is an active
  // SPEND identity before authorization is ever granted); estimation reuses
  // it as-is rather than re-deriving or trusting a different address.
  const provider=ProviderFactory.getProvider(intent.asset.symbol);
  if(!(provider instanceof EvmProvider))throw new Error('EVM token construction blocked: no EVM provider is configured for this token.');
  const gasLimit=await provider.estimateErc20TransferGas(intent.from,intent.asset.tokenContract,data);

  return createDraft(intent,'EVM_ERC20_TRANSFER',{type:'legacy',chainId:requireField(networkState.chainId,'chainId','EVM'),nonce:requireField(networkState.nonce,'nonce','EVM'),to:intent.asset.tokenContract,value:'0',gasLimit:gasLimit.toString(),gasPrice:requireField(networkState.gasPriceBaseUnits,'gasPriceBaseUnits','EVM'),data,tokenContract:intent.asset.tokenContract,tokenAmountBaseUnits:amount.toString(),recipient:intent.to});
 }
 const amount=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals??18);
 return createDraft(intent,'EVM_TRANSFER',{type:'legacy',chainId:requireField(networkState.chainId,'chainId','EVM'),nonce:requireField(networkState.nonce,'nonce','EVM'),to:intent.to,value:amount.toString(),gasLimit:'21000',gasPrice:requireField(networkState.gasPriceBaseUnits,'gasPriceBaseUnits','EVM'),data:'0x'});
}};

function utxoAdapter(chain:'BITCOIN'|'LITECOIN'):ChainAdapter{return {chain,validateRecipient:v=>validateUtxoAddress(v,chain),async buildDraft({intent,networkState}){
 requireAvailable(networkState,chain); if(!this.validateRecipient(intent.to))throw new Error(`Invalid ${chain} recipient address.`); if(intent.amountUnit!=='NATIVE')throw new Error('UTXO token construction is unsupported.');
 const target=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals??8); const rate=BigInt(requireField(networkState.feePerByteBaseUnits,'feePerByteBaseUnits',chain)); if(rate<=0n||target<=0n)throw new Error('Invalid UTXO amount or fee rate.'); const source=requireField(networkState.utxos,'utxos',chain); const ordered=[...source].filter(x=>x.statusConfirmed).sort((a,b)=>BigInt(a.valueBaseUnits)<BigInt(b.valueBaseUnits)?-1:1); const selected=[]; const seen=new Set<string>(); let total=0n; let fee=0n;
 for(const u of ordered){const key=u.txid+':'+u.vout;if(seen.has(key)||! /^[0-9a-fA-F]{64}$/.test(u.txid)||!Number.isSafeInteger(u.vout)||u.vout<0||BigInt(u.valueBaseUnits)<=0n)throw new Error('Invalid or duplicate UTXO.');seen.add(key);selected.push({txid:u.txid,vout:u.vout,valueBaseUnits:u.valueBaseUnits});total+=BigInt(u.valueBaseUnits);fee=BigInt(10+selected.length*68+2*31)*rate;if(total>=target+fee)break;}
 if(total<target+fee)throw new Error(`Insufficient confirmed ${chain} UTXOs for amount plus estimated fee.`); const change=total-target-fee;
 // All inputs are spending from this wallet's own address, so every input
 // shares the exact same locking script - compute it once from the known
 // source address rather than needing a per-UTXO lookup.
 const sourceScriptPubKeyHex=Buffer.from(bitcoin.address.toOutputScript(intent.from,utxoNetwork(chain))).toString('hex');
 return createDraft(intent,'UTXO_TRANSFER',{inputs:selected,outputs:[{address:intent.to,valueBaseUnits:target.toString()},...(change>0n?[{address:intent.from,valueBaseUnits:change.toString(),purpose:'CHANGE'}]:[])],feeRateBaseUnitsPerVbyte:rate.toString(),feeBaseUnits:fee.toString(),changeAddress:intent.from,selectionPolicy:'CONFIRMED_ASCENDING_VALUE',sourceScriptPubKeyHex});
}};}

const solana:ChainAdapter={chain:'SOLANA',validateRecipient:validateBase5832,async buildDraft({intent,networkState}){
 requireAvailable(networkState,'SOLANA'); if(!this.validateRecipient(intent.to))throw new Error('Invalid Solana recipient address.'); const from=new SolanaWeb3.PublicKey(intent.from),to=new SolanaWeb3.PublicKey(intent.to); const lamports=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals??9); if(lamports>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Solana amount exceeds safe integer range for transaction construction.');
 const tx=new SolanaWeb3.Transaction({recentBlockhash:requireField(networkState.latestBlockhash,'latestBlockhash','SOLANA'),feePayer:from}); tx.add(SolanaWeb3.SystemProgram.transfer({fromPubkey:from,toPubkey:to,lamports:Number(lamports)})); const msg=tx.serializeMessage();
 return createDraft(intent,'SOLANA_TRANSFER',{recentBlockhash:networkState.latestBlockhash,lastValidBlockHeight:networkState.lastValidBlockHeight,feeLamports:networkState.feeLamports??'UNRESOLVED',instruction:{program:'system',type:'transfer',from:from.toBase58(),to:to.toBase58(),lamports:lamports.toString()},compiledMessageBase64:Buffer.from(msg).toString('base64')});
}};

const xrp:ChainAdapter={chain:'XRP',validateRecipient:validateXrp,async buildDraft({intent,networkState}){
 requireAvailable(networkState,'XRP');if(!this.validateRecipient(intent.to))throw new Error('Invalid XRP recipient address.'); const amount=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals??6); return createDraft(intent,'XRP_PAYMENT',{TransactionType:'Payment',Account:intent.from,Destination:intent.to,Amount:amount.toString(),Fee:requireField(networkState.baseFeeBaseUnits,'baseFeeBaseUnits','XRP'),Sequence:requireField(networkState.sequence,'sequence','XRP'),LastLedgerSequence:requireField(networkState.ledgerIndex,'ledgerIndex','XRP')+4,...(intent.memo?{Memos:[{Memo:{MemoData:Buffer.from(intent.memo,'utf8').toString('hex')}}]}:{})});
}};

const stellar:ChainAdapter={chain:'STELLAR',validateRecipient:validateStellar,async buildDraft({intent,networkState}){
 requireAvailable(networkState,'STELLAR');if(!this.validateRecipient(intent.to))throw new Error('Invalid Stellar recipient address.'); const amount=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals??7); return createDraft(intent,'STELLAR_PAYMENT',{source:intent.from,sequence:requireField(networkState.sequence,'sequence','STELLAR'),feeBaseUnits:requireField(networkState.baseFeeBaseUnits,'baseFeeBaseUnits','STELLAR'),networkPassphrase:requireField(networkState.networkPassphrase,'networkPassphrase','STELLAR'),operation:{type:'payment',destination:intent.to,asset:'native',amountBaseUnits:amount.toString(),amount:intent.amount}});
}};

const algo:ChainAdapter={chain:'ALGORAND',validateRecipient:validateAlgo,async buildDraft({intent,networkState}){
 requireAvailable(networkState,'ALGORAND');if(!this.validateRecipient(intent.to))throw new Error('Invalid Algorand recipient address.'); const amount=AssetAmountService.decimalToBaseUnits(intent.amount,intent.asset.decimals??6); return createDraft(intent,'ALGORAND_PAYMENT',{sender:intent.from,receiver:intent.to,amountMicroAlgos:amount.toString(),feeMicroAlgos:requireField(networkState.feeBaseUnits,'feeBaseUnits','ALGORAND'),firstRound:requireField(networkState.firstValidRound,'firstValidRound','ALGORAND'),lastRound:requireField(networkState.lastValidRound,'lastValidRound','ALGORAND'),genesisHash:requireField(networkState.genesisHash,'genesisHash','ALGORAND'),genesisId:requireField(networkState.genesisId,'genesisId','ALGORAND')});
}};

export const ChainAdapterFactory={get(chain:SupportedChain):ChainAdapter{switch(chain){case'EVM':return evm;case'BITCOIN':return utxoAdapter('BITCOIN');case'LITECOIN':return utxoAdapter('LITECOIN');case'SOLANA':return solana;case'XRP':return xrp;case'STELLAR':return stellar;case'ALGORAND':return algo;default:{const exhaustive:never=chain;throw new Error(`Unsupported chain adapter: ${String(exhaustive)}`);}}}};
