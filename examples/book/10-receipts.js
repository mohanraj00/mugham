export function renewalHandler(service, log) {
  const receipts = new Map();
  let attempts = 0;

  return async (tool, args, _id, { key }) => {
    attempts += 1;
    log(`Request ${attempts} reached the service.`);
    const earlier = receipts.get(key);
    if (earlier) {
      log(`The service found the same key and returned receipt ${earlier.reference}.`);
      return earlier;
    }

    const receipt = { ...service.renew(tool, args), key };
    if (!receipt.ok) return receipt;
    receipts.set(key, receipt);
    log(`The service changed the return date to ${service.due}.`);
    if (attempts === 1) {
      log('The first reply did not reach the page.');
      throw new Error('The fixture lost the reply.');
    }
    return receipt;
  };
}
