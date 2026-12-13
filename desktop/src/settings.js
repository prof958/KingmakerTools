const $ = (id) => document.getElementById(id);

function render(info) {
  $("host").checked = info.hostOnNetwork;
  $("password").value = info.partyPassword;
  $("port").value = info.port;
  const list = $("list");
  list.replaceChildren(
    ...info.addresses.map((a) => {
      const code = document.createElement("code");
      code.textContent = a;
      return code;
    })
  );
  $("addresses").hidden = info.addresses.length === 0;
}

window.kt.getSettings().then(render);

$("close").addEventListener("click", () => window.close());
$("save").addEventListener("click", async () => {
  $("error").textContent = "";
  $("save").disabled = true;
  $("save").textContent = "Restarting…";
  const result = await window.kt.saveSettings({
    hostOnNetwork: $("host").checked,
    partyPassword: $("password").value,
    port: $("port").value,
  });
  $("save").disabled = false;
  $("save").textContent = "Save";
  if (result.error) $("error").textContent = result.error;
  else render(result.info);
});
